// Harbor owns the SPA. Keep the local experiment controls outside its React tree.
const entry = document.createElement("a");
entry.href = "/bench";
entry.textContent = "LazyGoal · Experiments";
entry.style.cssText = "position:fixed;bottom:16px;right:20px;z-index:50;background:#152e35;color:white;padding:9px 14px;border-radius:7px;font:500 13px system-ui;box-shadow:0 2px 8px #0002";
document.body.append(entry);
document.addEventListener("click", event => {
    if (event.target.closest('a[href="/run"]')) {
        event.preventDefault();
        event.stopPropagation();
        location.assign("/bench");
    }
}, true);
