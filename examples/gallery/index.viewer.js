
const examples = [
  ["bowerbird", "Architecture with status tracking"],
  ["proposal-to-merge", "Statechart: proposal to merge"],
  ["pi-packages", "Concept map, static"],
];
const modes = [["flat-lr", "Flat · left to right"], ["flat-td", "Flat · top down"], ["iso-lr", "Isometric · left to right"], ["iso-td", "Isometric · top down"]];
const root = document.documentElement;
function draw() {
  const theme = root.dataset.theme;
  document.getElementById("g").innerHTML = examples.map(([name, title]) => `
    <h2>${title}</h2><div class="row">${modes.map(([dir, label]) => `
      <figure><a href="${dir}/${name}.html"><img loading="lazy" alt="${title}, ${label}" src="${dir}/${name}.${theme}.svg"></a>
      <figcaption><span>${label}</span><span><a href="${dir}/${name}.html">HTML</a> · <a href="${dir}/${name}.${theme}.webp">WebP</a></span></figcaption></figure>`).join("")}</div>`).join("");
}
document.getElementById("t").onclick = () => { root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark"; draw(); };
draw();
