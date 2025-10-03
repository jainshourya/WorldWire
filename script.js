const infoBox = document.getElementById("infoBox");
const searchBar = document.getElementById("searchBar");

const NEWS_API_KEY = "pub_10c79f86082e458e9deef7157804b737"; 
const NEWS_BASE = "https://newsdata.io/api/1";

const map = L.map("map").setView([20, 0], 2);
L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
  attribution: "© OpenStreetMap contributors"
}).addTo(map);

fetch("https://raw.githubusercontent.com/johan/world.geo.json/master/countries.geo.json")
  .then(r => r.json())
  .then(data => {
    L.geoJSON(data, {
      style: () => ({
        color: "#006994",
        weight: 1,
        fillColor: "#009688",
        fillOpacity: 0.3
      }),
      onEachFeature: (feature, layer) => {
        layer.on("click", () => handleCountry(feature, layer));
        layer.bindTooltip(feature.properties.name, { sticky: true });
      }
    }).addTo(map);
  });

searchBar.addEventListener("keypress", e => {
  if (e.key === "Enter") {
    const query = searchBar.value.trim();
    if (query) displayCountry(query);
  }
});

async function handleCountry(feature, layer) {
  map.fitBounds(layer.getBounds().pad(0.5));
  await displayCountry(feature.properties.name);
}

const NEGATIVE_BY_SLUG = {
  "georgia": ['"Georgia Tech"', "Bulldogs", "Savannah", "Atlanta", '"state of Georgia"'],
  "jordan": ['"Michael Jordan"', '"Air Jordan"', '"Jordan shoes"', '"Jordan Brand"'],
  "turkey": ["Thanksgiving", '"wild turkey"', '"turkey recipe"', '"turkey hunting"'],
  "chad": ['"Chad Ochocinco"', '"Chad Michael"', "Chadwick"],
  "niger": ["Nigeria"],      
  "guinea": ['"guinea pig"'] 
};

function buildDisambiguatedQuery(c) {
  const names = new Set();

  if (c.name?.official) names.add(`"${c.name.official}"`);
  if (c.name?.common) names.add(`"${c.name.common}"`);

  (c.altSpellings || []).slice(0, 3).forEach(n => {
    if (n && n.length > 3) names.add(`"${n}"`);
  });

  if (Array.isArray(c.capital) && c.capital[0]) {
    names.add(`"${c.capital[0]}"`);
  }

  const dem = c.demonyms?.eng?.m || c.demonyms?.eng?.f;
  if (dem) names.add(`"${dem}"`);

  const slug = (c.name?.common || "").toLowerCase();
  const negatives = (NEGATIVE_BY_SLUG[slug] || []).map(term => `-${term}`);

  const q = `(${Array.from(names).join(" OR ")}) ${negatives.join(" ")}`.trim();
  return {
    q,
    searchIn: "title,description",
  };
}

function fmtDate(iso) {
  try {
    const d = new Date(iso);
    return d.toLocaleString("en-GB", {
      year: "numeric", month: "short", day: "2-digit",
      hour: "2-digit", minute: "2-digit"
    });
  } catch { return ""; }
}

async function displayCountry(name) {
  infoBox.innerHTML = `<p>Loading ${name}…</p>`;
  try {
    let res = await fetch(`https://restcountries.com/v3.1/name/${encodeURIComponent(name)}?fullText=true`);
    if (!res.ok) res = await fetch(`https://restcountries.com/v3.1/name/${encodeURIComponent(name)}`);
    const json = await res.json();
    const c = Array.isArray(json) ? json[0] : json;

    const flag = c.flags?.svg || "";
    const region = c.region || "";

    // Build the news query
    const { q } = buildDisambiguatedQuery(c);
    
    // Fetch news from NewsData.io
    const newsUrl = new URL(`${NEWS_BASE}/news`);
    newsUrl.searchParams.set("apikey", NEWS_API_KEY);
    newsUrl.searchParams.set("q", q);
    newsUrl.searchParams.set("language", "en");
    newsUrl.searchParams.set("size", "8");

    const newsRes = await fetch(newsUrl.toString());
    const newsData = await newsRes.json();
    const articles = newsData.results || [];

    const seen = new Set();
    const filteredArticles = articles.filter(a => {
      if (!a.link) return false;
      if (seen.has(a.link)) return false;
      seen.add(a.link);
      return true;
    });

    let newsHtml = "";
    if (filteredArticles.length) {
      newsHtml = `<h3>📰 Latest News</h3>` + filteredArticles.map(a => `
        <div class="news-item">
          <a href="${a.link}" target="_blank" rel="noopener">
            <h3>${a.title || "Untitled"}</h3>
          </a>
          ${a.description ? `<p>${a.description}</p>` : ""}
          <p style="font-size:.8rem;opacity:.85;margin-top:.25rem;">
            ${a.source_id ? `Source: ${a.source_id} · ` : ""}${a.pubDate ? fmtDate(a.pubDate) : ""}
          </p>
        </div>
      `).join("");
    } else {
      newsHtml = `<p>No recent English news found.</p>`;
    }

    infoBox.innerHTML = `
      <h2>${c.name.common} ${flag ? `<img src="${flag}" alt="flag" style="width:30px;vertical-align:middle;margin-left:6px;border-radius:4px;">` : ""}</h2>
      <p><strong>Capital:</strong> ${c.capital?.[0] || "N/A"}</p>
      <p><strong>Region:</strong> ${region}</p>
      <p><strong>Population:</strong> ${c.population?.toLocaleString() || "N/A"}</p>
      <hr>
      ${newsHtml}
      <p style="margin-top:.6rem;font-size:.75rem;opacity:.8">Powered by NewsData.io</p>
    `;
  } catch (err) {
    console.error(err);
    infoBox.innerHTML = `<h2>${name}</h2><p>⚠️ Could not fetch data.</p>`;
  }
}

const toggleBtn = document.getElementById("themeToggle");
toggleBtn.addEventListener("click", () => {
  const body = document.body;
  if (body.getAttribute("data-theme") === "light") {
    body.removeAttribute("data-theme");
    toggleBtn.textContent = "🌙";
  } else {
    body.setAttribute("data-theme", "light");
    toggleBtn.textContent = "☀️";
  }
});
