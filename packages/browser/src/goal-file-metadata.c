#include <fcntl.h>
#include <stdbool.h>
#include <stddef.h>
#include <string.h>
#include <sys/param.h>
#include <sys/mount.h>
#include <sys/stat.h>
#include <sys/xattr.h>
#include <uuid/uuid.h>

// 只复制不影响权限、执行或正文解码的 Finder 元数据。其余属性不能静默丢弃。
static const char *const names[] = {
    "com.apple.metadata:_kMDItemUserTags",
    "com.apple.metadata:kMDItemFinderComment",
};
enum { ATTRIBUTE_COUNT = sizeof(names) / sizeof(names[0]), VALUE_LIMIT = 16 * 1024 };

typedef struct {
    bool present;
    size_t size;
    unsigned char value[VALUE_LIMIT];
} Attribute;

static bool ordinary_identity(filesec_t security, filesec_property_t property)
{
    int present = 0;
    uuid_t value;
    return filesec_query_property(security, property, &present) == 0
        && (!present || (filesec_get_property(security, property, &value) == 0 && uuid_is_null(value)));
}

static bool read_metadata(int fd, struct stat *info, Attribute *attributes)
{
    filesec_t security = filesec_init();
    if (security == NULL) return false;
    int acl = 0;
    bool ordinary = fstatx_np(fd, info, security) == 0
        && S_ISREG(info->st_mode) && info->st_nlink == 1 && info->st_flags == 0
        && filesec_query_property(security, FILESEC_ACL, &acl) == 0 && !acl
        && ordinary_identity(security, FILESEC_UUID) && ordinary_identity(security, FILESEC_GRPUUID);
    filesec_free(security);
    if (!ordinary) return false;

    char listed[512];
    ssize_t length = flistxattr(fd, NULL, 0, XATTR_SHOWCOMPRESSION);
    if (length < 0 || (size_t)length > sizeof(listed)
        || flistxattr(fd, listed, sizeof(listed), XATTR_SHOWCOMPRESSION) != length) return false;
    if (length != 0) {
        // 只在原生支持扩展属性的本机 APFS 上保留属性，不生成 AppleDouble 辅助文件。
        struct statfs volume;
        if (fstatfs(fd, &volume) != 0 || strcmp(volume.f_fstypename, "apfs") != 0) return false;
    }
    for (size_t offset = 0; offset < (size_t)length;) {
        const char *name = listed + offset;
        const char *end = memchr(name, '\0', (size_t)length - offset);
        if (end == NULL) return false;
        size_t index = 0;
        while (index < ATTRIBUTE_COUNT && strcmp(names[index], name) != 0) index++;
        if (index == ATTRIBUTE_COUNT || attributes[index].present) return false;
        Attribute *attribute = &attributes[index];
        ssize_t bytes = fgetxattr(fd, name, attribute->value, sizeof(attribute->value), 0, 0);
        if (bytes < 0 || (size_t)bytes > sizeof(attribute->value)) return false;
        attribute->present = true;
        attribute->size = (size_t)bytes;
        offset = (size_t)(end - listed) + 1;
    }
    return true;
}

static bool read_destination(int fd, const struct stat *original, Attribute *attributes)
{
    struct stat info;
    return read_metadata(fd, &info, attributes)
        && info.st_mode == original->st_mode && info.st_uid == original->st_uid && info.st_gid == original->st_gid
        && info.st_dev == original->st_dev && info.st_ino != original->st_ino;
}

static bool copy_attributes(int destination, const struct stat *original, const Attribute *expected)
{
    Attribute current[ATTRIBUTE_COUNT] = {0};
    if (!read_destination(destination, original, current)) return false;
    for (size_t index = 0; index < ATTRIBUTE_COUNT; index++) {
        // 临时文件不应自带其他元数据，不覆盖已有属性。
        if (current[index].present) return false;
        if (expected[index].present
            && fsetxattr(destination, names[index], expected[index].value, expected[index].size,
                0, XATTR_CREATE) != 0) return false;
    }
    return true;
}

static bool verify_attributes(int destination, const struct stat *original, const Attribute *expected)
{
    Attribute current[ATTRIBUTE_COUNT] = {0};
    if (!read_destination(destination, original, current)) return false;
    for (size_t index = 0; index < ATTRIBUTE_COUNT; index++) {
        if (current[index].present != expected[index].present || current[index].size != expected[index].size
            || memcmp(current[index].value, expected[index].value, expected[index].size) != 0) return false;
    }
    return true;
}

int main(int argc, char **argv)
{
    // 文件描述符由已完成作用域和版本检查的提交进程传入；不接受路径。
    struct stat source;
    Attribute attributes[ATTRIBUTE_COUNT] = {0};
    if (argc != 2 || !read_metadata(3, &source, attributes)) return 2;
    if (strcmp(argv[1], "inspect") == 0) return 0;
    if (strcmp(argv[1], "copy") == 0 && copy_attributes(4, &source, attributes)) return 0;
    if (strcmp(argv[1], "verify") == 0 && verify_attributes(4, &source, attributes)) return 0;
    return 2;
}
