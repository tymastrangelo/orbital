// stuff every page uses

// Where the API lives. On chronos the API sits next to the site under /tmastrangelo/api (nginx proxy),
// anywhere else (my laptop) it's the backend running on port 9311.
let API_BASE = location.hostname.endsWith("elon.edu") ? "/tmastrangelo/api" : "http://localhost:9311";

// one function for every API call: api("GET", "/launches") or api("PUT", "/watchitem/3", {note: "hi"})
// returns the parsed JSON, throws an Error with the backend's message if it wasn't a 2xx.
// gives up after 10 seconds so a dead backend doesn't leave the page hanging.
async function api(method, path, body) {
    let options = {method: method, signal: AbortSignal.timeout(10000)};
    if (body !== undefined) {
        options.headers = {"Content-Type": "application/json"};
        options.body = JSON.stringify(body);
    }

    let response;
    try {
        response = await fetch(API_BASE + path, options);
    } catch (error) {
        setApiStatus(false);
        throw new Error(error.name === "TimeoutError" ? "Request timed out" : "Network error", {cause: error});
    }

    // an nginx error page or an empty body isn't JSON, don't blow up on it
    let data = await response.json().catch(function () {
        return null;
    });
    if (!response.ok) {
        // 4xx means the API answered (like a 404 for a missing id), 5xx means it's broken
        setApiStatus(response.status < 500);
        throw new Error((data && data.message) || "Request failed (" + response.status + ")");
    }
    setApiStatus(true);
    return data;
}

// the little status light in the header. state is true/false, or "warn" for partly working.
// text is optional.
function setApiStatus(state, text) {
    let pill = document.querySelector(".status-pill");
    if (!pill) {
        return;
    }
    let cls = state === "warn" ? "is-warn" : (state ? "is-ok" : "is-down");
    pill.classList.remove("is-ok", "is-warn", "is-down");
    pill.classList.add(cls);
    pill.lastElementChild.textContent = text || (state ? "Data link live" : "Data link down");
}

// shown at the top of the page when the API can't be reached. the technical reason only goes to the console
function showLoadError(error) {
    console.error(error);
    let main = document.querySelector("main");
    if (!main || main.querySelector(".load-error")) {
        return;
    }
    let banner = document.createElement("p");
    banner.className = "note load-error";
    banner.setAttribute("role", "alert");
    banner.textContent = "Can't reach the ORBITAL data service right now. Check your connection and try refreshing the page.";
    main.prepend(banner);
}

// text from the API (and notes users type) must never go into innerHTML raw
function escapeHtml(text) {
    let div = document.createElement("div");
    div.textContent = text === null || text === undefined ? "" : String(text);
    return div.innerHTML.replace(/"/g, "&quot;");
}

let monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// turns "go" / "tbd" / "delayed" into the css class + text for a badge
function launchBadge(status) {
    if (status === "go") {
        return '<span class="badge status-good">Go</span>';
    } else if (status === "delayed") {
        return '<span class="badge status-bad">Delayed</span>';
    } else {
        return '<span class="badge status-warn">TBD</span>';
    }
}

function hazardBadge(hazardous, longText) {
    if (hazardous) {
        return '<span class="badge status-warn">' + (longText ? "Hazardous" : "Yes") + '</span>';
    }
    return '<span class="badge status-good">' + (longText ? "Not hazardous" : "No") + '</span>';
}

function pad(num) {
    if (num < 10) {
        return "0" + num;
    }
    return "" + num;
}

// "2026-11-02T18:30:00Z" -> "11/02/2026"
function formatDate(dateString) {
    dateString = String(dateString || "");
    // add a time if there isn't one so it doesn't shift a day back
    if (dateString.length === 10) {
        dateString = dateString + "T12:00:00";
    }
    let d = new Date(dateString);
    if (isNaN(d)) {
        return "Unknown date";
    }
    return pad(d.getMonth() + 1) + "/" + pad(d.getDate()) + "/" + d.getFullYear();
}

// Date -> "14:05 UTC"
function utcTime(d) {
    return pad(d.getUTCHours()) + ":" + pad(d.getUTCMinutes()) + " UTC";
}

// 3200000 -> "3.2M"
function shortKm(km) {
    return (km / 1000000).toFixed(1) + "M";
}

// closer pass = fuller bar. 15 million km or more is basically empty
function proximityPercent(km) {
    let percent = Math.round(100 - (km / 150000));
    if (!(percent >= 5)) {
        percent = 5;
    }
    if (percent > 100) {
        percent = 100;
    }
    return percent;
}

// keeps the clock in the header current
function updateClock() {
    let clock = document.querySelector(".utc-clock");
    if (!clock) {
        return;
    }
    let now = new Date();
    clock.textContent = pad(now.getUTCMonth() + 1) + "/" + pad(now.getUTCDate()) + "/" + now.getUTCFullYear()
        + " " + utcTime(now);
}

updateClock();
setInterval(updateClock, 30000);
