// Asteroids page (asteroids.html)

let asteroids = [];
let savedAsteroidIds = [];


function showStats() {
    let hazardCount = 0;
    let closest = null;

    for (let i = 0; i < asteroids.length; i++) {
        if (asteroids[i].hazardous) {
            hazardCount++;
        }
        if (closest === null || asteroids[i].missDistanceKm < closest) {
            closest = asteroids[i].missDistanceKm;
        }
    }

    document.getElementById("stat-tracked").textContent = asteroids.length;
    document.getElementById("stat-hazard").textContent = hazardCount;
    // value is shown as "3.2M" so say km in the label's value too
    document.getElementById("stat-closest").textContent = closest === null ? "-" : shortKm(closest) + " km";
}


// size of the rock drawing, just rough buckets
function rockSize(maxDiameter) {
    if (maxDiameter < 50) {
        return 20;
    } else if (maxDiameter < 200) {
        return 26;
    } else if (maxDiameter < 500) {
        return 52;
    }
    return 64;
}


function watchControl(rock) {
    if (savedAsteroidIds.includes(rock.asteroidId)) {
        return '<a class="btn-ghost" href="watchlist.html">Saved - view</a>';
    }
    return '<button type="button" class="btn-ghost" data-id="' + Number(rock.asteroidId) + '" aria-label="' + escapeHtml("Watch " + rock.name) + '">+ Watch</button>';
}


function showCards() {
    let raw = document.getElementById("neo-search").value.trim();
    let search = raw.toLowerCase();
    let grid = document.getElementById("neo-grid");

    let matches = asteroids.filter(function (rock) {
        return rock.name.toLowerCase().includes(search);
    });

    document.getElementById("result-count").textContent = matches.length + (matches.length === 1 ? " asteroid shown" : " asteroids shown");

    if (matches.length === 0) {
        if (asteroids.length === 0) {
            grid.innerHTML = '<p class="note">No asteroid passes to show right now.</p>';
        } else {
            grid.innerHTML = '<p class="note">No asteroids match "' + escapeHtml(raw) + '". <a href="#" id="clear-search">Clear search</a></p>';
        }
        return;
    }

    grid.innerHTML = "";
    matches.forEach(function (rock) {
        let sizeText = rock.minDiameterM + " to " + rock.maxDiameterM;
        let percent = proximityPercent(rock.missDistanceKm);

        let card = document.createElement("article");
        card.className = "panel neo-card";
        if (rock.hazardous) {
            card.classList.add("is-hazard");
        }

        card.innerHTML = `
            <div class="panel-head">
                <h3>${escapeHtml(rock.name)}</h3>
                ${hazardBadge(rock.hazardous, true)}
            </div>
            <div class="neo-visual" aria-hidden="true" style="--size: ${rockSize(rock.maxDiameterM)}px">
                <span class="neo-rock" style="--p: ${percent / 100}"></span>
            </div>
            <dl class="readout">
                <div><dt>Closest approach</dt><dd>${escapeHtml(formatDate(rock.approachDate))}</dd></div>
                <div><dt>Miss distance</dt><dd>${shortKm(rock.missDistanceKm)} <small>km</small></dd></div>
                <div><dt>Estimated size</dt><dd>${sizeText} <small>m</small></dd></div>
                <div><dt>Speed</dt><dd>${Number(rock.speedKmh).toLocaleString()} <small>km/h</small></dd></div>
            </dl>
            <div class="neo-proximity">Proximity <span class="meter ${rock.hazardous ? "meter-warn" : ""}" role="img" aria-label="Proximity ${percent}% (${shortKm(rock.missDistanceKm)} km miss distance)" style="--fill: ${percent}%"></span></div>
            <div class="neo-actions">${watchControl(rock)}</div>
        `;
        grid.appendChild(card);
    });
}


// POST /watchitem
async function saveAsteroid(id, button) {
    let rock = asteroids.find(function (a) {
        return a.asteroidId === id;
    });
    if (!rock || button.getAttribute("aria-disabled") === "true") {
        return;
    }

    let body = {
        type: "asteroid",
        refId: rock.asteroidId,
        title: rock.name + " Close Approach",
        date: rock.approachDate,
        detail: (rock.missDistanceKm / 1000000).toFixed(1) + " million km",
        badge: rock.hazardous ? "Hazardous" : "Not hazardous",
        badgeStatus: rock.hazardous ? "warn" : "good",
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

    savedAsteroidIds.push(id);
    let link = document.createElement("a");
    link.className = "btn-ghost";
    link.href = "watchlist.html";
    link.textContent = "Saved - view";
    button.replaceWith(link);
    announce(rock.name + " saved to your watchlist");
}


document.getElementById("neo-search").addEventListener("input", showCards);
document.getElementById("neo-form").addEventListener("submit", function (e) {
    e.preventDefault();
    showCards();
});

document.getElementById("neo-grid").addEventListener("click", function (e) {
    if (e.target.id === "clear-search") {
        e.preventDefault();
        let box = document.getElementById("neo-search");
        box.value = "";
        showCards();
        box.focus();
        return;
    }
    let button = e.target.closest("button[data-id]");
    if (button) {
        saveAsteroid(Number(button.dataset.id), button);
    }
});

async function loadAsteroids() {
    document.getElementById("neo-grid").innerHTML = '<p class="note">Loading asteroids...</p>';
    try {
        asteroids = await api("GET", "/asteroids");
    } catch (error) {
        document.getElementById("neo-grid").innerHTML = "";
        showLoadError(error);
        return;
    }
    // mark asteroids already on the watchlist; failure here is not fatal
    let watchItems = await api("GET", "/watchitems").catch(function () { return []; });
    savedAsteroidIds = watchItems.filter(function (w) {
        return w.type === "asteroid";
    }).map(function (w) {
        return w.refId;
    });

    showStats();
    showCards();
}

loadAsteroids();
