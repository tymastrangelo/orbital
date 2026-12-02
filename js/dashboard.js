// Dashboard page (index.html)
// builds every panel from the API (launches, iss, asteroids, spaceweather, apod).
// each panel loads on its own, so one broken feed doesn't take the others down with it.

let stageNames = ["Static fire", "Rollout", "Prop load", "Liftoff", "Orbit"];
let nextLaunch = null;
let countdownTimer = null;
let lastSpokenMinute = null;

// one entry per panel: where its data comes from, what draws it, and how often to re-fetch (ms)
let panels = {
    launch:  {path: "/launches",     render: showNextLaunch, every: 5 * 60 * 1000},
    iss:     {path: "/iss",          render: showIss,        every: 10 * 1000},
    neo:     {path: "/asteroids",    render: showAsteroids,  every: 30 * 60 * 1000},
    weather: {path: "/spaceweather", render: showWeather,    every: 5 * 60 * 1000},
    apod:    {path: "/apod",         render: showApod,       every: 60 * 60 * 1000}
};

// small helpers
function byId(id) {
    return document.getElementById(id);
}

// API numbers might come back null or as strings once the real feeds are plugged in
function num(value, digits) {
    let n = Number(value);
    if (value === null || value === undefined || value === "" || !isFinite(n)) {
        return "--";
    }
    return digits === undefined ? n.toLocaleString("en-US") : n.toFixed(digits);
}


// ---- panel states (loading / error / empty / ok) ----
function panelEl(name) {
    return document.querySelector('[data-panel="' + name + '"]');
}

// state is "ok", "is-loading", "is-error" or "is-empty"
function setPanelState(name, state, message) {
    let panel = panelEl(name);
    let box = panel.querySelector(".panel-state");
    panel.classList.remove("is-loading", "is-error", "is-empty");
    box.removeAttribute("role");
    if (state === "ok") {
        return;
    }
    panel.classList.add(state);
    box.textContent = message;

    if (state === "is-error") {
        box.setAttribute("role", "status");
        let retry = document.createElement("button");
        retry.type = "button";
        retry.className = "btn-ghost";
        retry.textContent = "Retry";
        retry.setAttribute("aria-label", "Retry loading " + panel.querySelector("h2").textContent);
        retry.addEventListener("click", function () {
            setPanelState(name, "is-loading", "Loading...");
            loadPanel(name).then(updateFeedStatus);
        });
        box.appendChild(retry);
    }
}

async function loadPanel(name) {
    let panel = panels[name];
    panel.loadedAt = Date.now();
    try {
        let data = await api("GET", panel.path);
        setPanelState(name, "ok");
        panel.render(data);
        panel.failed = false;
        panel.hasData = true;
    } catch (error) {
        console.error("Panel '" + name + "' failed:", error);
        panel.failed = true;
        // if we already have data on screen, keep showing it rather than blanking the panel
        if (!panel.hasData) {
            setPanelState(name, "is-error", "Couldn't load this panel. ");
        }
    }
}

// header status light: how many of the 5 feeds actually answered
function updateFeedStatus() {
    let names = Object.keys(panels);
    let live = names.filter(function (name) {
        return !panels[name].failed;
    }).length;

    if (live === names.length) {
        setApiStatus(true, "All feeds live");
    } else if (live === 0) {
        setApiStatus(false, "Data link down");
    } else {
        setApiStatus("warn", live + " of " + names.length + " feeds live");
    }
    byId("dash-meta").textContent = "Last checked " + utcTime(new Date());
}


// ---- next launch ----
// soonest launch that hasn't happened yet (null if there isn't one)
function findNextLaunch(launches, now) {
    let soonest = null;
    for (let i = 0; i < launches.length; i++) {
        let time = new Date(launches[i].launchDate).getTime();
        if (isNaN(time) || time <= now) {
            continue;
        }
        if (soonest === null || time < new Date(soonest.launchDate).getTime()) {
            soonest = launches[i];
        }
    }
    return soonest;
}

function showNextLaunch(launchList) {
    nextLaunch = Array.isArray(launchList) ? findNextLaunch(launchList, Date.now()) : null;
    if (!nextLaunch) {
        setPanelState("launch", "is-empty", "No upcoming launches on the schedule right now.");
        return;
    }

    byId("launch-name").innerHTML = escapeHtml(nextLaunch.rocket) + " <span>|</span> " + escapeHtml(nextLaunch.mission);
    byId("launch-name").title = nextLaunch.rocket + " | " + nextLaunch.mission;
    byId("launch-meta").textContent = nextLaunch.provider + " / " + nextLaunch.location;
    byId("launch-status").innerHTML = '<span class="sr-only">Status: </span>' + launchBadge(nextLaunch.status);

    let when = new Date(nextLaunch.launchDate);
    byId("launch-time").textContent = "Liftoff " + pad(when.getUTCMonth() + 1) + "/" + pad(when.getUTCDate())
        + "/" + when.getUTCFullYear() + " " + utcTime(when);

    let current = Number(nextLaunch.currentStage);
    let stagesHtml = "";
    for (let i = 0; i < stageNames.length; i++) {
        if (i < current) {
            stagesHtml += '<li class="done">' + stageNames[i] + '<span class="sr-only"> (done)</span></li>';
        } else if (i === current) {
            stagesHtml += '<li class="current" aria-current="step">' + stageNames[i] + '<span class="sr-only"> (current)</span></li>';
        } else {
            stagesHtml += '<li>' + stageNames[i] + '</li>';
        }
    }
    byId("stage-track").innerHTML = stagesHtml;

    lastSpokenMinute = null;
    updateCountdown();
    startCountdown();
}

function updateCountdown() {
    if (!nextLaunch) {
        return;
    }
    let msLeft = new Date(nextLaunch.launchDate) - new Date();
    let open = msLeft <= 0;

    byId("cd-clock").hidden = open;
    byId("cd-open").hidden = !open;
    if (open) {
        // only say it once, then stop ticking until the next launch refresh picks a new one
        if (lastSpokenMinute !== "open") {
            lastSpokenMinute = "open";
            byId("cd-sr").textContent = "Liftoff window open";
        }
        stopCountdown();
        return;
    }

    let totalSeconds = Math.floor(msLeft / 1000);
    let days = Math.floor(totalSeconds / 86400);
    let hours = Math.floor((totalSeconds % 86400) / 3600);
    let mins = Math.floor((totalSeconds % 3600) / 60);
    let secs = totalSeconds % 60;

    byId("cd-days").textContent = pad(days);
    byId("cd-hours").textContent = pad(hours);
    byId("cd-mins").textContent = pad(mins);
    byId("cd-secs").textContent = pad(secs);

    // screen readers get a plain sentence that only changes once a minute, not every second
    let minuteKey = days + ":" + hours + ":" + mins;
    if (minuteKey !== lastSpokenMinute) {
        lastSpokenMinute = minuteKey;
        byId("cd-sr").textContent = "T minus " + days + " days, " + hours + " hours, " + mins + " minutes";
    }
}

function startCountdown() {
    if (countdownTimer === null && !document.hidden) {
        countdownTimer = setInterval(updateCountdown, 1000);
    }
}

function stopCountdown() {
    clearInterval(countdownTimer);
    countdownTimer = null;
}


// ---- ISS ----
// 27.4512, "N", "S" -> "27.45° N"
function degrees(value, positive, negative) {
    let n = Number(value);
    if (value === null || value === undefined || !isFinite(n)) {
        return "--";
    }
    return Math.abs(n).toFixed(2) + "° " + (n >= 0 ? positive : negative);
}

function showIss(iss) {
    iss = iss || {};
    let lat = degrees(iss.latitude, "N", "S");
    let lon = degrees(iss.longitude, "E", "W");

    byId("iss-readout").innerHTML = `
        <div><dt>Latitude</dt><dd>${lat}</dd></div>
        <div><dt>Longitude</dt><dd>${lon}</dd></div>
        <div><dt>Altitude</dt><dd>${num(iss.altitudeKm, 0)} <small>km</small></dd></div>
        <div><dt>Speed</dt><dd>${num(iss.speedKmh)} <small>km/h</small></dd></div>
        <div><dt>Over</dt><dd title="${escapeHtml(iss.over)}">${escapeHtml(iss.over || "--")}</dd></div>
    `;

    let stamp = new Date(iss.timestamp);
    byId("iss-time").textContent = isNaN(stamp) ? "" : "As of " + utcTime(stamp);

    // put the dot on the map: x is longitude (-180..180), y is latitude (90..-90)
    let map = byId("iss-map");
    let blip = byId("iss-blip");
    let latNum = Number(iss.latitude);
    let lonNum = Number(iss.longitude);
    if (lat === "--" || lon === "--") {
        blip.hidden = true;
        map.setAttribute("aria-label", "ISS position unavailable");
        return;
    }
    let x = ((lonNum + 180) / 3.6).toFixed(2) + "%";
    let y = ((90 - latNum) / 1.8).toFixed(2) + "%";

    // leave a small dot where it just was, so the ground track builds up while the page is open
    if (!blip.hidden && blip.style.getPropertyValue("--x") && blip.style.getPropertyValue("--x") !== x) {
        let dot = document.createElement("span");
        dot.className = "iss-trail";
        dot.style.setProperty("--x", blip.style.getPropertyValue("--x"));
        dot.style.setProperty("--y", blip.style.getPropertyValue("--y"));
        map.insertBefore(dot, blip);
        let trail = map.querySelectorAll(".iss-trail");
        if (trail.length > 60) {
            trail[0].remove();
        }
    }

    blip.hidden = false;
    blip.style.setProperty("--x", x);
    blip.style.setProperty("--y", y);
    blip.classList.toggle("flip", lonNum > 120);
    map.setAttribute("aria-label", "Map showing the ISS at " + lat + ", " + lon
        + (iss.over ? ", over " + iss.over : ""));
}


// ---- asteroids table ----
function showAsteroids(asteroidList) {
    let tbody = byId("neo-table-body");
    if (!Array.isArray(asteroidList) || asteroidList.length === 0) {
        tbody.innerHTML = '<tr><td colspan="4" class="empty-row">No close approaches listed right now.</td></tr>';
        return;
    }

    // closest pass first
    let rocks = asteroidList.slice().sort(function (a, b) {
        return a.missDistanceKm - b.missDistanceKm;
    });

    let rows = "";
    rocks.forEach(function (rock) {
        let percent = proximityPercent(rock.missDistanceKm);
        let millions = num(rock.missDistanceKm / 1000000, 1);
        rows += `
            <tr>
                <td class="obj-name" data-label="Name">${escapeHtml(rock.name)}</td>
                <td class="num" data-label="Miss distance">${millions} million km</td>
                <td data-label="Proximity"><span class="${rock.hazardous ? "meter meter-warn" : "meter"}" role="img" aria-label="Proximity ${percent} percent" style="--fill: ${percent}%"></span></td>
                <td data-label="Hazard">${hazardBadge(rock.hazardous, false)}</td>
            </tr>`;
    });
    tbody.innerHTML = rows;
}


// ---- space weather ----
function showWeather(w) {
    w = w || {};
    let kp = Number(w.kpIndex);
    let hasKp = w.kpIndex !== null && w.kpIndex !== undefined && isFinite(kp);

    // Kp under 4 is quiet, 4 is active, 5 and up is a geomagnetic storm
    let level = "Quiet";
    let levelClass = "";
    if (kp >= 5) {
        level = "Storm";
        levelClass = "is-bad";
    } else if (kp >= 4) {
        level = "Active";
        levelClass = "is-warn";
    }

    let gauge = byId("kp-gauge");
    gauge.classList.remove("is-warn", "is-bad");
    if (levelClass) {
        gauge.classList.add(levelClass);
    }
    gauge.style.setProperty("--value", hasKp ? Math.min(Math.max(kp, 0), 9) : 0);

    let kpText = hasKp ? (Number.isInteger(kp) ? String(kp) : kp.toFixed(1)) : "--";
    byId("kp-num").innerHTML = kpText + "<small>/9</small>";
    byId("kp-label").textContent = hasKp ? "Kp / " + level : "Kp index";
    gauge.setAttribute("aria-label", hasKp ? "Kp index " + kpText + " out of 9, " + level.toLowerCase() : "Kp index unavailable");

    // M and X class flares are the big ones
    let flare = w.flareClass ? String(w.flareClass) : "";
    let flareStatus = "status-good";
    if (flare.startsWith("X")) {
        flareStatus = "status-bad";
    } else if (flare.startsWith("M")) {
        flareStatus = "status-warn";
    }
    let flareText = flare && flare.toLowerCase() !== "none" ? flare + " class" : "None";

    let storm = w.stormLevel ? String(w.stormLevel) : "None";
    let stormStatus = storm.toLowerCase() === "none" ? "status-good" : "status-bad";

    byId("weather-list").innerHTML = `
        <li><span>Solar flare</span><span class="badge ${flareStatus}">${escapeHtml(flareText)}</span></li>
        <li><span>Geomagnetic storm</span><span class="badge ${stormStatus}">${escapeHtml(storm)}</span></li>
    `;

    let updated = new Date(w.updated);
    byId("weather-updated").textContent = isNaN(updated) ? "" : "Updated " + formatDate(w.updated) + " " + utcTime(updated);
}


// ---- APOD ----
function showApod(a) {
    a = a || {};
    let title = a.title || "Astronomy picture of the day";
    byId("apod-date").textContent = a.date ? formatDate(a.date) : "";
    byId("apod-title").textContent = title;
    byId("apod-text").textContent = a.explanation || "";

    let caption = byId("apod-caption");
    caption.textContent = a.caption || "";
    caption.hidden = !a.caption;

    let frame = byId("apod-frame");
    let layout = byId("apod-layout");
    let img = byId("apod-image");
    let url = String(a.imageUrl || "");

    // some days APOD is a video, or the link is dead. then just show the text.
    function noImage() {
        frame.hidden = true;
        layout.classList.add("no-image");
    }
    if (!/^https?:\/\//i.test(url)) {
        noImage();
        return;
    }
    if (img.getAttribute("src") === url) {
        return;
    }
    img.onload = function () {
        frame.hidden = false;
        layout.classList.remove("no-image");
    };
    img.onerror = noImage;
    img.alt = title;
    img.src = url;
}


// ---- loading + refreshing ----
async function loadDashboard() {
    await Promise.allSettled(Object.keys(panels).map(loadPanel));
    updateFeedStatus();
}

// runs every 10 seconds. re-fetches whichever panels are due (the ISS every time,
// the rest every few minutes) and does nothing while the tab is in the background
async function refreshDue() {
    if (document.hidden) {
        return;
    }
    let now = Date.now();
    let due = Object.keys(panels).filter(function (name) {
        return now - panels[name].loadedAt >= panels[name].every - 500;
    });
    if (due.length === 0) {
        return;
    }
    await Promise.allSettled(due.map(loadPanel));
    updateFeedStatus();
}

document.addEventListener("visibilitychange", function () {
    if (document.hidden) {
        stopCountdown();
    } else {
        updateCountdown();
        startCountdown();
        refreshDue();
    }
});

loadDashboard();
setInterval(refreshDue, 10000);
