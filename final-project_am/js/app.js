"use strict";

const byId = id => document.getElementById(id);
const catalog = byId("catalog");
const cards = Array.from(catalog.querySelectorAll("article"));
const query = byId("query");
const pace = byId("pace");
const sort = byId("sort");
const details = byId("details");
const page = document.body.dataset.page;
const personalKey = "getsGoodPicks";
const quickStart = {tv: 2, games: 45, movies: 10, books: 2};
const units = {tv: "episode", games: "minutes", movies: "minutes", books: "chapter"};
const media = {tv: "TV Show", games: "Game", movies: "Movie", books: "Book"};
let current = page;
let selected;
let canStore = true;
let picks = {list: [], times: {}, updated: 0};

// A file opened from a ZIP can have separate browser storage on each page.
// Pass a copy of the list to the other local pages when following the menu.
const offline = location.protocol === "file:";
function loadPicks() {
    try {
        const data = JSON.parse(localStorage.getItem(personalKey));
        if (data && data.updated > picks.updated) picks = data;
    } catch {
        canStore = false;
    }

    if (offline) {
        try {
            const incoming = JSON.parse(new URLSearchParams(location.search).get("picks"));
            if (incoming && incoming.updated > picks.updated && Array.isArray(incoming.list)
                && incoming.times && typeof incoming.times === "object") {
                picks = incoming;
                storePicks();
            }
        } catch {
            // Ignore an incomplete link and use the browser's copy.
        }
    }
}

function storePicks() {
    try {
        localStorage.setItem(personalKey, JSON.stringify(picks));
    } catch {
        canStore = false;
    }
}

function updateLinks() {
    if (!offline || !picks.updated) return;
    const params = new URLSearchParams({picks: JSON.stringify(picks)});
    document.querySelectorAll("[data-link]").forEach(link => {
        const destination = link.dataset.link;
        if (destination === "list" && page === "index") return;
        const file = destination === "list" ? "index" : destination;
        link.href = file + ".html?" + params + (destination === "list" ? "#list" : "");
    });
}

function savePicks() {
    picks.updated = Date.now();
    storePicks();
    updateLinks();
    showBookmarks();
}

function titleOf(card) {
    return card.querySelector(".open-title").textContent;
}

function showBookmarks() {
    byId("total").textContent = picks.list.length;
    cards.forEach(card => {
        const saved = picks.list.includes(card.dataset.id);
        const button = card.querySelector(".bookmark");
        button.classList.toggle("saved", saved);
        const name = titleOf(card);
        button.setAttribute("aria-label", saved ? "Remove " + name + " from My List" : "Save " + name + " to My List");
        button.title = saved ? "Remove from My List" : "Add to My List";
    });
    if (selected) {
        const saved = picks.list.includes(selected.dataset.id);
        byId("save").classList.toggle("saved", saved);
        byId("save").querySelector("span").textContent = saved ? "Remove from My List" : "Add to My List";
    }
}

function toggleBookmark(card) {
    const id = card.dataset.id;
    if (picks.list.includes(id)) {
        picks.list = picks.list.filter(item => item !== id);
    } else {
        picks.list.push(id);
    }
    savePicks();
    if (current === "list") {
        filterTitles();
        if (!details.open && card.hidden) byId("heading").focus();
    }
    const action = picks.list.includes(id) ? " added to My List." : " removed from My List.";
    byId("message").textContent = titleOf(card) + action + (canStore ? "" : " Saved for this visit only.");
}

// Search also matches titles with curly apostrophes or different punctuation.
function normalize(text) {
    return text.toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
}

function visible(card) {
    const data = card.dataset;
    if (current === "list" && !picks.list.includes(data.id)) return false;
    if (current !== "index" && current !== "list" && current !== data.type) return false;
    const fast = Number(data.time) <= quickStart[data.type];
    if ((pace.value === "quick" && !fast) || (pace.value === "slow" && fast)) return false;
    const terms = [titleOf(card), data.genre, data.author, media[data.type], data.year, data.id].join(" ");
    const search = normalize(query.value);
    const haystack = normalize(terms);
    return search.split(" ").every(word => haystack.includes(word));
}

function filterTitles() {
    const matches = cards.filter(visible);
    cards.forEach(card => { card.hidden = !matches.includes(card); });
    byId("count").textContent = matches.length;
    byId("label").textContent = query.value.trim() ? "Search results" : current === "list" ? "My List" : "Browse titles";
    byId("message").textContent = matches.length === 1 ? "1 title found" : matches.length + " titles found";
    const empty = byId("empty");
    empty.hidden = matches.length > 0;
    const noSaves = current === "list" && picks.list.length === 0;
    empty.querySelector("h3").textContent = noSaves ? "Your list is empty" : "No matches found";
    empty.querySelector("p").textContent = noSaves
        ? "Select the bookmark on a cover to keep it here for later."
        : "Try a different title or change the pace filter.";
    byId("reset").textContent = noSaves ? "Browse all titles" : "Clear filters";
}

function sortTitles() {
    // Start from the original order each time so Featured restores the page.
    const order = cards.slice();
    if (sort.value === "abc") order.sort((a, b) => titleOf(a).localeCompare(titleOf(b)));
    if (sort.value === "new") order.sort((a, b) => b.dataset.year - a.dataset.year);
    if (sort.value === "old") order.sort((a, b) => a.dataset.year - b.dataset.year);
    if (sort.value === "fast") order.sort((a, b) => a.dataset.time - b.dataset.time);
    order.forEach(card => catalog.append(card));
}

function resetFilters() {
    query.value = "";
    pace.value = "all";
    sort.value = "featured";
    sortTitles();
    filterTitles();
}

query.addEventListener("input", filterTitles);
pace.addEventListener("change", filterTitles);
sort.addEventListener("change", sortTitles);
byId("search").addEventListener("submit", event => {
    event.preventDefault();
    filterTitles();
    byId("heading").focus({preventScroll: true});
    byId("browse").scrollIntoView();
});
byId("reset").addEventListener("click", () => {
    if (current === "list" && !picks.list.length) {
        location.hash = "index";
    } else {
        resetFilters();
        query.focus();
    }
});

// Compare a personal estimate in the same units as the guide.
function compareTime() {
    const data = selected.dataset;
    const mine = picks.times[data.id];
    byId("remove").hidden = !mine;
    let result = "Only you can see your estimate.";
    if (mine) {
        const difference = mine - Number(data.time);
        const unit = units[data.type].replace(/s$/, "");
        const amount = Math.abs(difference);
        const distance = amount + " " + unit + (amount === 1 ? "" : "s");
        result = difference === 0 ? "You picked the same point as the guide."
            : "You got hooked " + distance + (difference < 0 ? " earlier." : " later.");
    }
    byId("comparison").textContent = result + (canStore ? "" : " Browser storage is off. Changes last for this visit only.");
}

function openTitle(card) {
    selected = card;
    const data = card.dataset;
    const art = byId("art");
    const image = card.querySelector("img").cloneNode();
    image.loading = "eager";
    const credit = card.querySelector(".credit").cloneNode(true);
    credit.textContent = "Image from " + credit.textContent;
    credit.target = "_blank";
    credit.rel = "noopener noreferrer";
    art.classList.toggle("wide", !!card.querySelector(".shot"));
    art.replaceChildren(image, credit);
    byId("genre").textContent = [media[data.type], data.year, data.genre].join(" · ");
    byId("title").textContent = titleOf(card);
    byId("author").textContent = data.author ? "by " + data.author : "";
    byId("answer").textContent = "Give it " + card.querySelector(".estimate").textContent;
    if (data.type === "tv" || data.type === "books") {
        byId("answer").textContent = "Give it until " + card.querySelector(".estimate").textContent;
    }
    byId("why").textContent = card.querySelector(".reason").textContent;
    const labels = {tv: "Episode", games: "Minutes played", movies: "Minute", books: "Chapter"};
    byId("unit").textContent = labels[data.type];
    byId("value").value = picks.times[data.id] || "";
    showBookmarks();
    compareTime();
    details.showModal();
    details.scrollTop = 0;
}

cards.forEach(card => {
    card.querySelector(".open-title").addEventListener("click", () => openTitle(card));
    card.querySelector(".bookmark").addEventListener("click", () => toggleBookmark(card));
});
byId("save").addEventListener("click", () => toggleBookmark(selected));
details.addEventListener("close", () => {
    if (selected && selected.hidden) byId("heading").focus();
});
byId("entry").addEventListener("submit", event => {
    event.preventDefault();
    const number = byId("value").valueAsNumber;
    if (!Number.isSafeInteger(number) || number < 1) return;
    picks.times[selected.dataset.id] = number;
    savePicks();
    compareTime();
});
byId("remove").addEventListener("click", () => {
    delete picks.times[selected.dataset.id];
    byId("value").value = "";
    savePicks();
    compareTime();
    byId("value").focus();
});
byId("about").addEventListener("click", () => byId("guide").showModal());
document.querySelectorAll("dialog").forEach(dialog => {
    dialog.addEventListener("click", event => {
        if (event.target !== dialog) return;
        const box = dialog.getBoundingClientRect();
        if (event.clientX < box.left || event.clientX > box.right ||
            event.clientY < box.top || event.clientY > box.bottom) dialog.close();
    });
});

// My List uses the home catalog so it can show all four formats together.
const startTitle = document.querySelector("h1").innerHTML;
const startIntro = byId("description").textContent;
const feature = document.querySelector(".feature");
if (feature) {
    feature.addEventListener("click", () => openTitle(cards.find(c => c.dataset.id === "elden-ring")));
}
function changeView() {
    const section = location.hash.slice(1);
    if (section === "browse" || section === "top") return;
    current = page;
    if (page === "index" && section === "list") current = "list";
    if (page === "index") {
        const showingList = current === "list";
        if (showingList) {
            document.querySelector("h1").textContent = "My List";
            byId("description").textContent = "The titles you bookmarked in this browser.";
        } else if (current === "index") {
            document.querySelector("h1").innerHTML = startTitle;
            byId("description").textContent = startIntro;
        }
        document.body.dataset.page = current;
        feature.hidden = current !== "index";
    }
    document.querySelectorAll("nav a, .my-list").forEach(link => {
        if (link.dataset.link === current) link.setAttribute("aria-current", "page");
        else link.removeAttribute("aria-current");
    });
    const placeholder = current === "list" ? "Search My List" : "Search titles, authors, or genres";
    query.placeholder = window.innerWidth < 631 && current !== "list" ? "Search titles" : placeholder;
    resetFilters();
}

loadPicks();
showBookmarks();
updateLinks();
changeView();
document.body.classList.add("enhanced");
document.querySelector(".skip").addEventListener("click", event => {
    event.preventDefault();
    byId("heading").focus();
    byId("browse").scrollIntoView();
});
document.querySelector('a[href="#top"]').addEventListener("click", event => {
    event.preventDefault();
    document.querySelector(".brand").focus();
    window.scrollTo(0, 0);
});
window.addEventListener("hashchange", changeView);
window.addEventListener("pageshow", event => {
    if (event.persisted) {
        loadPicks();
        showBookmarks();
        updateLinks();
        filterTitles();
    }
});
