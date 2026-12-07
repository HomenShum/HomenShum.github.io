const groups = [
  {id:'agent-systems',name:'Agent systems',color:'violet',intro:'Give agents boundaries, a way to act, and a record of what happened.',skills:[
    ['Tool orchestration','Route work through tools with explicit inputs and boundaries.', ['NodeAgent','NodeKit']],
    ['Research and memory','Carry source-backed work forward instead of starting from chat history.',['NodeBenchAI','NodeMem']],
  ]},
  {id:'shared-workflows',name:'Shared work',color:'clay',intro:'Make agent changes inspectable before they become shared state.',skills:[
    ['Safe shared edits','Version spreadsheet writes and keep agent changes reviewable.',['NodeRoom','NodeSlide']],
    ['Reviewable artifacts','Give people a real object they can edit and approve.',['NodeSlide','NodeRoom']],
  ]},
  {id:'proof-and-quality',name:'Proof & quality',color:'teal',intro:'Separate a claim from the check that could prove it wrong.',skills:[
    ['Evaluation and traces','Use explicit cases and traces to inspect what actually ran.',['NodeTrace','NodeProof']],
    ['Browser verification','Check the real interface and tie observed behavior to the change.',['agentic-ui-qa','NodeProof']],
  ]},
  {id:'creative-tools',name:'Creative tooling',color:'blue',intro:'Treat media output as an editable workflow with inspectable steps.',skills:[
    ['Video workflows','Build video reconstruction and reusable capture workflows.',['NodeVideo','FeatureClipStudio']],
    ['Voice workflows','Build voice-oriented tools as distinct surfaces with their own boundaries.',['NodeVoice']],
  ]},
];
const pathId = n => n.toLowerCase().replaceAll(' ', '-');
export const skillCss = `
.skill-page {padding-block:34px 60px;max-width:1000px;margin:auto}
.skill-page h1{font-size:clamp(2.4rem,8vw,4.8rem);letter-spacing:-.065em;line-height:1;margin:12px 0}
.skill-lead{max-width:620px;font-size:1.05rem;line-height:1.6;margin:0 0 24px;color:var(--muted,currentColor)}
.skill-pages-nav{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 18px}
.skill-pages-nav a,.skill-chip {display:inline-block;border:1px solid color-mix(in srgb,currentColor 28%,transparent);border-radius:999px;padding:7px 12px;font-size:.84rem}
.skill-pages-nav a:hover,.skill-chip:hover{text-decoration:underline}
.skill-map{display:block;width:100%;border:1px solid color-mix(in srgb,currentColor 23%,transparent);border-radius:20px;background:color-mix(in srgb,currentColor 3%,transparent)}
.skill-map .label{fill:currentColor;font-size:13px;letter-spacing:.09em}
.skill-map .text{fill:currentColor;font-size:15px;font-weight:650}
.skill-map .edge{fill:none;stroke:currentColor;stroke-width:1.65;opacity:.34}
.skill-map .node{fill:color-mix(in srgb,currentColor 5%,transparent);stroke:currentColor;stroke-opacity:.35}
.skill-map .mark-violet{fill:#9c78ce}.skill-map .mark-clay{fill:#d97757}.skill-map .mark-teal{fill:#4c9a88}.skill-map .mark-blue{fill:#5d90c8}
.skill-map a:is(:hover,:focus-visible) .node{stroke-opacity:1;stroke-width:2;fill:color-mix(in srgb,currentColor 11%,transparent)}
.skill-groups{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;margin:20px 0}
.skill-bucket{padding:18px;border:1px solid color-mix(in srgb,currentColor 20%,transparent);border-radius:16px;scroll-margin-top:20px;min-width:0}
.skill-bucket h2{font-size:1.15rem;margin:0 0 5px}.skill-bucket p{margin:0 0 13px;line-height:1.5}.skill-bucket details{padding:10px 0;border-top:1px solid color-mix(in srgb,currentColor 16%,transparent)}
.skill-bucket summary{cursor:pointer;font-weight:650}.skill-bucket details p{margin:9px 0}.skill-proof{display:flex;flex-wrap:wrap;gap:7px}
.skill-bucket:target{border-color:#d97757;box-shadow:inset 0 0 0 1px #d97757}
.skill-caption{font-size:.85rem;margin-top:8px;color:var(--muted,currentColor)}
.skill-page :is(a,summary):focus-visible{outline:2px solid currentColor;outline-offset:3px}
@media(max-width:700px){.skill-map,.skill-map-legend{display:none}.skill-groups{grid-template-columns:1fr}.skill-page{padding-top:23px}}
`;

export function skillBody({ esc, byRepo }) {
  for (const group of groups) for (const [, , refs] of group.skills)
    for (const repo of refs) if (!Object.hasOwn(byRepo, repo)) throw new Error('Unknown graph project: ' + repo);
  const names = [...new Set(groups.flatMap(g=>g.skills.flatMap(s=>s[2])))];
  const right = new Map(names.map((n,i)=>[n,58+32*i]));
  const skills=groups.flatMap(g=>g.skills.map(s=>({group:g, name:s[0], refs:s[2]})));
  const midY=i=>63+i*46;
  const groupY=i=>midY(i*2)+23;
  const edges=groups.map((g,i)=>g.skills.map((_,j)=>`<path d="M190 ${groupY(i)} C235 ${groupY(i)},235 ${midY(i*2+j)},280 ${midY(i*2+j)}"/>`).join('')).join('')
    +skills.map((s,i)=>s.refs.map(n=>`<path d="M528 ${midY(i)} C583 ${midY(i)},615 ${right.get(n)},674 ${right.get(n)}"/>`).join('')).join('');
  const box=(x,y,w,name,link,color)=>`<a href="${link}" tabindex="0" aria-label="${esc(name)}"><rect class="node" x="${x}" y="${y-13}" width="${w}" height="26" rx="8"/>${color?`<circle class="mark-${color}" cx="${x+13}" cy="${y}" r="4"/>`:''}<text class="text" x="${x+(color?24:11)}" y="${y+5}">${esc(name)}</text></a>`;
  const cards=groups.map(group=>`<section class="skill-bucket" id="${group.id}" tabindex="-1"><h2>${esc(group.name)}</h2><p>${esc(group.intro)}</p>
    ${group.skills.map(([name,why,refs])=>`<details open id="${pathId(name)}"><summary>${esc(name)}</summary><p>${esc(why)}</p><div class="skill-proof" aria-label="Project evidence">${refs.map(r=>`<a class="skill-chip" href="/${r.toLowerCase()}/">${esc(r)} <span aria-hidden="true">↗</span></a>`).join('')}</div></details>`).join('')}</section>`).join('');
  return `<p class="eyebrow">Portfolio / capability map</p><h1>Skill graph</h1><p class="skill-lead">Start with a capability. Follow it to the projects where I use it. The links lead to public work, not self-assigned proficiency scores.</p>
  <nav class="skill-pages-nav" aria-label="Skill groups">${groups.map(g=>`<a href="#${g.id}">${esc(g.name)}</a>`).join('')}</nav>
  <svg class="skill-map" viewBox="0 0 925 427" role="group" aria-label="Skill graph: domains connect to capabilities, which connect to projects">
  <text class="label" x="24" y="30">01 / DOMAIN</text><text class="label" x="280" y="30">02 / CAPABILITY</text><text class="label" x="674" y="30">03 / PROJECT</text>
  <g class="edge" aria-hidden="true">${edges}</g>
  ${groups.map((g,i)=>box(24,groupY(i),166,g.name,'#'+g.id,g.color)).join('')}
  ${skills.map((s,i)=>box(280,midY(i),248,s.name,'#'+pathId(s.name),s.group.color)).join('')}
  ${names.map(n=>box(674,right.get(n),225,n,'/'+n.toLowerCase()+'/')).join('')}
  </svg>
  <p class="skill-caption skill-map-legend">Choose a node to read the capability or open a project. Shared projects connect more than one capability.</p>
  <div class="skill-groups">${cards}</div><a href="/#projects">Browse all portfolio projects →</a>`;
}