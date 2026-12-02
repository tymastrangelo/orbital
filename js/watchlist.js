// Watchlist page (watchlist.html)
// this is the page that uses all of CRUD:
//   GET    /watchitems          load the list
//   POST   /watchitem           add (done from the launches and asteroids pages)
//   PUT    /watchitem/:id       edit the note on an item
//   DELETE /watchitem/:id       remove an item (after a 6 second undo window)

let watchItems = [];
let pendingRemovals = {};   // id -> {item, timer}
let UNDO_MS = 6000;


function noteHtml(item) {
    return item.note ? '<p class="watch-note">Note: ' + escapeHtml(item.note) + '</p>' : "";
}


function showWatchlist() {
    let list = document.getElementById("watchlist");
    let addBox = document.getElementById("watch-add");

    // clear everything except the "want to track more" box at the bottom
    list.querySelectorAll(".saved-item").forEach(function (li) {
        li.remove();
    });

    if (watchItems.length === 0) {
        let empty = document.createElement("li");
        empty.className = "watch-item saved-item";
        empty.innerHTML = '<p class="note">Your watchlist is empty. Press + Watch on a launch or asteroid to add it.</p>';
        list.insertBefore(empty, addBox);
        return;
    }

    // soonest first
    watchItems.sort(function (a, b) {
        return new Date(a.date) - new Date(b.date);
    });

    watchItems.forEach(function (item) {
        let d = new Date(item.date + "T12:00:00");
        // these go into class names and attributes, so only let known values through (the backend checks them too)
        let id = Number(item.watchItemId);
        let status = ["good", "warn", "bad"].includes(item.badgeStatus) ? item.badgeStatus : "warn";
        let type = ["launch", "asteroid", "iss"].includes(item.type) ? item.type : "launch";
        let typeLabel = type === "iss" ? "ISS" : type.charAt(0).toUpperCase() + type.slice(1);
        let title = escapeHtml(item.title);

        let li = document.createElement("li");
        li.className = "watch-item saved-item watch-" + type;
        li.dataset.id = id;
        li.innerHTML = `
            <div class="watch-date"><span class="watch-day">${pad(d.getDate())}</span><span class="watch-month">${monthNames[d.getMonth()]}</span></div>
            <div class="watch-card">
                <div>
                    <span class="watch-type">${typeLabel}</span>
                    <h3>${title}</h3>
                    <p>${formatDate(item.date)} / ${escapeHtml(item.detail)}</p>
                    <div class="note-slot">${noteHtml(item)}</div>
                </div>
                <div class="watch-actions">
                    <span class="badge status-${status}">${escapeHtml(item.badge)}</span>
                    <button type="button" class="btn-ghost" data-action="edit" data-id="${id}" aria-label="${escapeHtml("Edit note for " + item.title)}">${item.note ? "Edit note" : "Add note"}</button>
                    <button type="button" class="btn-ghost btn-remove" data-action="remove" data-id="${id}" aria-label="${escapeHtml("Remove " + item.title + " from watchlist")}">Remove</button>
                </div>
            </div>
        `;
        list.insertBefore(li, addBox);
    });
}


function focusButton(id, action) {
    let button = document.querySelector('#watchlist button[data-action="' + action + '"][data-id="' + id + '"]');
    if (button) {
        button.focus();
        return true;
    }
    return false;
}

function focusHeading() {
    let h1 = document.querySelector("h1");
    h1.tabIndex = -1;
    h1.focus();
}


// swap the note for an inline form
function editNote(id) {
    let item = watchItems.find(function (w) {
        return w.watchItemId === id;
    });
    let li = document.querySelector('#watchlist li[data-id="' + id + '"]');
    if (!item || !li || li.querySelector(".note-form")) {
        return;
    }
    let slot = li.querySelector(".note-slot");
    let form = document.createElement("form");
    form.className = "note-form";
    form.innerHTML = `
        <label class="sr-only" for="note-input-${id}">${escapeHtml("Note for " + item.title)}</label>
        <input type="text" id="note-input-${id}" maxlength="200" autocomplete="off" placeholder="Add a note">
        <button type="submit" class="btn-ghost">Save</button>
        <button type="button" class="btn-ghost" data-action="cancel">Cancel</button>
    `;
    let input = form.querySelector("input");
    input.value = item.note || "";

    function cancel() {
        slot.innerHTML = noteHtml(item);
        focusButton(id, "edit");
    }
    form.querySelector('[data-action="cancel"]').addEventListener("click", cancel);
    form.addEventListener("keydown", function (e) {
        if (e.key === "Escape") {
            e.preventDefault();
            cancel();
        }
    });
    form.addEventListener("submit", async function (e) {
        e.preventDefault();
        let buttons = form.querySelectorAll("button");
        buttons.forEach(function (b) { b.disabled = true; });
        try {
            let updated = await api("PUT", "/watchitem/" + id, {note: input.value.trim()});
            item.note = updated.note;
        } catch (error) {
            buttons.forEach(function (b) { b.disabled = false; });
            toast("Could not save the note: " + error.message);
            input.focus();
            return;
        }
        showWatchlist();
        focusButton(id, "edit");
        announce(item.note ? "Note saved" : "Note cleared");
    });

    slot.innerHTML = "";
    slot.appendChild(form);
    input.focus();
}


// remove right away, but only DELETE once the undo window passes
function removeItem(id) {
    let index = watchItems.findIndex(function (w) {
        return w.watchItemId === id;
    });
    if (index === -1) {
        return;
    }
    let item = watchItems[index];
    watchItems.splice(index, 1);
    showWatchlist();

    // focus the next item's remove button, else the previous one, else the heading
    let neighbor = watchItems[index] || watchItems[index - 1];
    if (!neighbor || !focusButton(neighbor.watchItemId, "remove")) {
        focusHeading();
    }

    pendingRemovals[id] = {
        item: item,
        timer: setTimeout(function () {
            finishRemoval(id);
        }, UNDO_MS)
    };
    announce("Removed " + item.title);
    toast('Removed "' + item.title + '"', {
        actionLabel: "Undo",
        timeout: UNDO_MS,
        onAction: function () {
            let pending = pendingRemovals[id];
            if (!pending) {
                return;
            }
            clearTimeout(pending.timer);
            delete pendingRemovals[id];
            watchItems.push(pending.item);
            showWatchlist();
            focusButton(id, "remove");
            announce("Restored " + item.title);
        }
    });
}

// DELETE /watchitem/:id
async function finishRemoval(id) {
    let pending = pendingRemovals[id];
    if (!pending) {
        return;
    }
    delete pendingRemovals[id];
    try {
        await api("DELETE", "/watchitem/" + id);
    } catch (error) {
        watchItems.push(pending.item);
        showWatchlist();
        toast('Could not remove "' + pending.item.title + '": ' + error.message);
    }
}

// leaving the page mid-undo-window: send the deletes now so they are not lost
window.addEventListener("pagehide", function () {
    Object.keys(pendingRemovals).forEach(function (id) {
        clearTimeout(pendingRemovals[id].timer);
        fetch(API_BASE + "/watchitem/" + id, {method: "DELETE", keepalive: true});
    });
    pendingRemovals = {};
});


document.getElementById("watchlist").addEventListener("click", function (e) {
    let button = e.target.closest("button[data-action]");
    if (!button || !button.dataset.id) {
        return;
    }
    let id = Number(button.dataset.id);
    if (button.dataset.action === "edit") {
        editNote(id);
    } else if (button.dataset.action === "remove") {
        removeItem(id);
    }
});


// GET /watchitems
async function loadWatchlist() {
    let loading = document.getElementById("watch-loading");
    try {
        watchItems = await api("GET", "/watchitems");
    } catch (error) {
        loading.remove();
        showLoadError(error);
        return;
    }
    loading.remove();
    document.getElementById("watch-add").hidden = false;
    showWatchlist();
}

loadWatchlist();
