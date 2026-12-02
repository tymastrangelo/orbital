// stuff every page uses

// Where the API lives. On chronos the API sits next to the site under /tmastrangelo/api (nginx proxy),
// anywhere else (my laptop) it's the backend running on port 9311.
let API_BASE = location.hostname.endsWith("elon.edu") ? "/tmastrangelo/api" : "http://localhost:9311";

// one function for every API call: api("GET", "/launches") or api("PUT", "/watchitem/3", {note: "hi"})
// returns the parsed JSON, throws an Error with the backend's message if it wasn't a 2xx
async function api(method, path, body) {
    let options = {method: method};
    if (body !== undefined) {
        options.headers = {"Content-Type": "application/json"};
        options.body = JSON.stringify(body);
    }
    let response = await fetch(API_BASE + path, options);
    let data = await response.json();
    if (!response.ok) {
        throw new Error(data.message || "Request failed");
    }
    return data;
}

// shown at the top of the page when the API can't be reached
function showLoadError(error) {
    console.error(error);
    let banner = document.createElement("p");
    banner.className = "note";
    banner.setAttribute("role", "alert");
    banner.textContent = "Could not load data from the ORBITAL API (" + error.message + "). Try refreshing the page.";
    document.querySelector("main").prepend(banner);
}

// watchlist text comes from the API and users can type notes, so never put it in innerHTML raw
function escapeHtml(text) {
    let div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML;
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
    // add a time if there isn't one so it doesn't shift a day back
    if (dateString.length === 10) {
        dateString = dateString + "T12:00:00";
    }
    let d = new Date(dateString);
    return pad(d.getMonth() + 1) + "/" + pad(d.getDate()) + "/" + d.getFullYear();
}

// 3200000 -> "3.2M"
function shortKm(km) {
    return (km / 1000000).toFixed(1) + "M";
}

// closer pass = fuller bar. 15 million km or more is basically empty
function proximityPercent(km) {
    let percent = Math.round(100 - (km / 150000));
    if (percent < 5) {
        percent = 5;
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
        + " " + pad(now.getUTCHours()) + ":" + pad(now.getUTCMinutes()) + " UTC";
}

updateClock();
setInterval(updateClock, 30000);
