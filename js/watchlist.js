// Watchlist page (watchlist.html)
// this is the page that uses all of CRUD:
//   GET    /watchitems          load the list
//   POST   /watchitem           add (done from the launches page)
//   PUT    /watchitem/:id       edit the note on an item
//   DELETE /watchitem/:id       remove an item

let watchItems = [];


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
        empty.innerHTML = '<p class="note">Nothing saved yet.</p>';
        list.insertBefore(empty, addBox);
        return;
    }

    // soonest first
    watchItems.sort(function (a, b) {
        return new Date(a.date) - new Date(b.date);
    });

    watchItems.forEach(function (item) {
        let d = new Date(item.date + "T12:00:00");
        // these go into class names and onclick, so only let known values through (the backend checks them too)
        let id = Number(item.watchItemId);
        let status = ["good", "warn", "bad"].includes(item.badgeStatus) ? item.badgeStatus : "warn";
        let type = ["launch", "asteroid", "iss"].includes(item.type) ? item.type : "launch";
        let typeLabel = type === "iss" ? "ISS" : type.charAt(0).toUpperCase() + type.slice(1);

        let li = document.createElement("li");
        li.className = "watch-item saved-item watch-" + type;
        li.innerHTML = `
            <div class="watch-date"><span class="watch-day">${pad(d.getDate())}</span><span class="watch-month">${monthNames[d.getMonth()]}</span></div>
            <div class="watch-card">
                <div>
                    <span class="watch-type">${typeLabel}</span>
                    <h3>${escapeHtml(item.title)}</h3>
                    <p>${formatDate(item.date)} / ${escapeHtml(item.detail)}</p>
                    ${item.note ? '<p class="watch-note">Note: ' + escapeHtml(item.note) + '</p>' : ""}
                </div>
                <div class="watch-actions">
                    <span class="badge status-${status}">${escapeHtml(item.badge)}</span>
                    <button type="button" class="btn-ghost" onclick="editNote(${id})">Note</button>
                    <button type="button" class="btn-ghost btn-remove" onclick="removeItem(${id})">Remove</button>
                </div>
            </div>
        `;
        list.insertBefore(li, addBox);
    });
}


// PUT /watchitem/:id
async function editNote(id) {
    let item = watchItems.find(function (w) {
        return w.watchItemId === id;
    });

    let newNote = prompt("Note for " + item.title + ":", item.note);
    if (newNote === null) {
        return;
    }

    try {
        let updated = await api("PUT", "/watchitem/" + id, {note: newNote.trim()});
        item.note = updated.note;
    } catch (error) {
        alert("Could not save the note: " + error.message);
        return;
    }
    showWatchlist();
}


// DELETE /watchitem/:id
async function removeItem(id) {
    try {
        await api("DELETE", "/watchitem/" + id);
    } catch (error) {
        alert("Could not remove that item: " + error.message);
        return;
    }
    watchItems = watchItems.filter(function (w) {
        return w.watchItemId !== id;
    });
    showWatchlist();
}


// GET /watchitems
async function loadWatchlist() {
    try {
        watchItems = await api("GET", "/watchitems");
    } catch (error) {
        showLoadError(error);
        return;
    }
    showWatchlist();
}

loadWatchlist();
