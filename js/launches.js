// Launches page (launches.html)

let launches = [];
let activeProvider = "All";
let savedIds = [];


// stat boxes at the top
function showStats() {
    let go = 0;
    let tbd = 0;
    let delayed = 0;

    for (let i = 0; i < launches.length; i++) {
        if (launches[i].status === "go") {
            go++;
        } else if (launches[i].status === "delayed") {
            delayed++;
        } else {
            tbd++;
        }
    }

    document.getElementById("stat-total").textContent = launches.length;
    document.getElementById("stat-go").textContent = go;
    document.getElementById("stat-tbd").textContent = tbd;
    document.getElementById("stat-delayed").textContent = delayed;
}


// "2026-12-02T18:30:00Z" -> "Dec 2, 18:30 UTC"
function formatLaunchTime(iso) {
    let d = new Date(iso);
    return monthNames[d.getUTCMonth()] + " " + d.getUTCDate() + ", " + pad(d.getUTCHours()) + ":" + pad(d.getUTCMinutes()) + " UTC";
}


// one chip per provider, built once; clicking only toggles the active state
function buildChips() {
    let providers = ["All"];
    launches.forEach(function (launch) {
        if (!providers.includes(launch.provider)) {
            providers.push(launch.provider);
        }
    });

    let chipRow = document.getElementById("provider-chips");
    chipRow.innerHTML = "";

    providers.forEach(function (provider) {
        let chip = document.createElement("button");
        chip.type = "button";
        chip.className = "chip";
        chip.textContent = provider;
        chip.setAttribute("aria-pressed", provider === activeProvider ? "true" : "false");
        chip.classList.toggle("chip-active", provider === activeProvider);
        chip.addEventListener("click", function () {
            activeProvider = provider;
            chipRow.querySelectorAll(".chip").forEach(function (c) {
                let on = c === chip;
                c.classList.toggle("chip-active", on);
                c.setAttribute("aria-pressed", on ? "true" : "false");
            });
            showTable();
        });
        chipRow.appendChild(chip);
    });
}


function watchButton(launch, saved) {
    if (saved) {
        return '<a class="btn-ghost" href="watchlist.html">Saved - view</a>';
    }
    let label = escapeHtml("Watch " + launch.rocket + " " + launch.mission);
    return '<button type="button" class="btn-ghost" data-id="' + Number(launch.launchId) + '" aria-label="' + label + '">+ Watch</button>';
}


function showTable() {
    let search = document.getElementById("launch-search").value.toLowerCase().trim();
    let tbody = document.getElementById("launch-table-body");
    let rows = "";
    let shown = 0;

    launches.forEach(function (launch) {
        if (activeProvider !== "All" && launch.provider !== activeProvider) {
            return;
        }

        let text = (launch.rocket + " " + launch.mission + " " + launch.provider).toLowerCase();
        if (search !== "" && !text.includes(search)) {
            return;
        }

        let saved = savedIds.includes(launch.launchId);
        rows += `<tr>
            <td data-label="Date">${escapeHtml(formatLaunchTime(launch.launchDate))}</td>
            <td class="obj-name" data-label="Rocket">${escapeHtml(launch.rocket)}</td>
            <td data-label="Mission">${escapeHtml(launch.mission)}</td>
            <td data-label="Provider">${escapeHtml(launch.provider)}</td>
            <td data-label="Location">${escapeHtml(launch.location)}</td>
            <td data-label="Status">${launchBadge(launch.status)}</td>
            <td data-label="Watch">${watchButton(launch, saved)}</td>
        </tr>`;
        shown++;
    });

    if (shown === 0) {
        let msg = launches.length === 0 ? "No upcoming launches right now." : "No launches match that search.";
        rows = '<tr><td colspan="7" class="empty-row">' + msg
            + (launches.length > 0 ? ' <a href="#" id="clear-search">Clear search</a>' : "") + '</td></tr>';
    }
    tbody.innerHTML = rows;
    document.getElementById("result-count").textContent = shown + (shown === 1 ? " launch shown" : " launches shown");
}


// POST /watchitem
// no watchItemId in the body, the backend makes that (same as createStudent)
async function saveLaunch(id, button) {
    let launch = launches.find(function (l) {
        return l.launchId === id;
    });
    if (!launch || button.getAttribute("aria-disabled") === "true") {
        return;
    }

    let badge = "TBD";
    let badgeStatus = "warn";
    if (launch.status === "go") {
        badge = "Go";
        badgeStatus = "good";
    } else if (launch.status === "delayed") {
        badge = "Delayed";
        badgeStatus = "bad";
    }

    let body = {
        type: "launch",
        refId: launch.launchId,
        title: launch.rocket + " | " + launch.mission,
        date: launch.launchDate.substring(0, 10),
        detail: launch.location,
        badge: badge,
        badgeStatus: badgeStatus,
        note: ""
    };

    button.setAttribute("aria-disabled", "true");
    try {
        await api("POST", "/watchitem", body);
    } catch (error) {
        button.removeAttribute("aria-disabled");
        toast("Could not save to your watchlist: " + error.message);
        return;
    }

    savedIds.push(id);
    let link = document.createElement("a");
    link.className = "btn-ghost";
    link.href = "watchlist.html";
    link.textContent = "Saved - view";
    button.replaceWith(link);
    announce(launch.rocket + " " + launch.mission + " saved to your watchlist");
}


document.getElementById("launch-search").addEventListener("input", showTable);
document.getElementById("launch-form").addEventListener("submit", function (e) {
    e.preventDefault();
    showTable();
});

// one listener for every +Watch button and the clear-search link
document.getElementById("launch-table-body").addEventListener("click", function (e) {
    if (e.target.id === "clear-search") {
        e.preventDefault();
        let box = document.getElementById("launch-search");
        box.value = "";
        showTable();
        box.focus();
        return;
    }
    let button = e.target.closest("button[data-id]");
    if (button) {
        saveLaunch(Number(button.dataset.id), button);
    }
});

async function loadLaunches() {
    document.getElementById("launch-table-body").innerHTML = '<tr><td colspan="7" class="empty-row">Loading launches...</td></tr>';
    try {
        launches = await api("GET", "/launches");
    } catch (error) {
        document.getElementById("launch-table-body").innerHTML = "";
        showLoadError(error);
        return;
    }
    // already-saved launches show "Saved - view"; if this fails the page still works
    let watchItems = await api("GET", "/watchitems").catch(function () { return []; });
    savedIds = watchItems.filter(function (w) {
        return w.type === "launch";
    }).map(function (w) {
        return w.refId;
    });

    showStats();
    buildChips();
    showTable();
}

loadLaunches();
