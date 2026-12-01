import sys
from dataclasses import replace
from pathlib import Path
from tempfile import TemporaryDirectory

from crapper.analyze import analyze_files
from crapper.coverage import CoverageBundle, load_bundle, parse_lcov
from crapper.crap import sort_entries
from crapper.discover import is_test_file, language_of
from crapper.languages.typescript import _module_namespace
from crapper.metrics import metrics_path, render_edn


def main():
    root = Path.cwd()
    coverage_path = root / "target/coverage/typescript/packages/lcov.info"
    if not coverage_path.is_file():
        sys.exit(f"Missing package coverage report at {coverage_path}")

    node_ids = dict(line.rstrip("\n").split("\t", 1) for line in sys.stdin)
    files = [
        root / path for path in node_ids
        if language_of(path) and not is_test_file(path)
    ]
    package_dir = root / "packages"
    package_files = [path for path in files if path.is_relative_to(package_dir)]
    other_files = [path for path in files if not path.is_relative_to(package_dir)]
    package_lcov = parse_lcov(coverage_path.read_text(encoding="utf-8"))
    if not any(path.relative_to(root).as_posix() in package_lcov for path in package_files):
        sys.exit(f"No UML package source files match {coverage_path}")

    package_coverage = CoverageBundle(lcov=package_lcov)
    entries = analyze_files(package_files, root, package_coverage)
    entries.extend(analyze_files(other_files, root, load_bundle(root)))

    for index, entry in enumerate(entries):
        if entry.language == "typescript":
            module = _module_namespace(entry.path, str(root))
            owner_suffix = entry.namespace.removeprefix(module)
            entries[index] = replace(entry, namespace=node_ids[entry.path] + owner_suffix)

    snapshot = metrics_path(root)
    snapshot.parent.mkdir(exist_ok=True)
    with TemporaryDirectory(dir=snapshot.parent) as staging_dir:
        staged = Path(staging_dir) / snapshot.name
        staged.write_text(render_edn(sort_entries(entries)), encoding="utf-8")
        staged.replace(snapshot)
    print(f"Wrote {len(entries)} CRAP entries to {snapshot.relative_to(root)}")


if __name__ == "__main__":
    main()
