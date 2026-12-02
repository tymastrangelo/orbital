// small UI helpers: toasts + screen reader announcements (loaded before the page scripts)

function liveRegion(id, className) {
    let el = document.getElementById(id);
    if (!el) {
        el = document.createElement("div");
        el.id = id;
        el.className = className;
        el.setAttribute("aria-live", "polite");
        document.body.appendChild(el);
    }
    return el;
}

// quiet message for screen readers only
function announce(msg) {
    let el = liveRegion("sr-announcer", "sr-only");
    el.setAttribute("role", "status");
    el.textContent = "";
    setTimeout(function () { el.textContent = msg; }, 50);
}

// toast("Saved", {actionLabel: "Undo", onAction: fn, timeout: 6000}); returns a dismiss function
function toast(message, options) {
    options = options || {};
    let region = liveRegion("toast-region", "toast-region");
    let el = document.createElement("div");
    el.className = "toast";
    el.setAttribute("role", "status");
    let text = document.createElement("span");
    text.textContent = message;
    el.appendChild(text);

    let timer = null;
    function dismiss() {
        clearTimeout(timer);
        el.remove();
    }
    if (options.actionLabel) {
        let button = document.createElement("button");
        button.type = "button";
        button.className = "btn-ghost";
        button.textContent = options.actionLabel;
        button.addEventListener("click", function () {
            dismiss();
            if (options.onAction) {
                options.onAction();
            }
        });
        el.appendChild(button);
    }
    region.appendChild(el);
    timer = setTimeout(dismiss, options.timeout || 4000);
    return dismiss;
}
