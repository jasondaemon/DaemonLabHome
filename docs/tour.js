// The order follows the dashboard sidebar. Related links follow the example data.
const pages = [
  {
    id: 'overview', title: 'Overview', question: 'What needs attention?',
    alt: 'A sunset clock, three gauges, four node graphs and one failed job',
    detail: 'All four nodes are ready and all eight public monitors are up. But look at Needs attention. The archive index failed at 6:02 PM. A green cluster can still miss a job.',
    design: 'I put exceptions next to the gauges so a single failure stays visible. The clock has a quieter job. It follows the local sky, with drifting clouds and rain that splashes off the digits in the running dashboard.',
    related: 'tasks', link: 'Trace the failed job'
  },
  {
    id: 'services', title: 'Services', question: 'Which shortcuts belong to everyone?',
    alt: 'A directory of sixteen sample services with stars and category filters',
    detail: 'The directory is shared. Stars belong to the browser. Two people can use the same set of bookmarks and still see different favorites when they open Home.',
    design: 'The portal checks the revision before saving an edit, so a stale browser cannot silently overwrite someone else’s change. Personal stars stay in local storage.',
    related: 'media', link: 'See what’s playing on Plex'
  },
  {
    id: 'hosts', title: 'Hosts', question: 'Why is echo at the top?',
    alt: 'Four ready nodes with echo showing two container restarts in 24 hours',
    detail: 'Echo is ready now, yet it recorded two container restarts in the last day. Its row rises above the others for review. The failure on Overview ran on atlas, so these restarts alone don’t explain it.',
    design: 'Current readiness and recent restarts answer different questions. The host view keeps both in sight and shows CPU, RAM, root storage and pod counts for each machine.',
    related: 'storage', link: 'Compare local and shared storage'
  },
  {
    id: 'media', title: 'Media', question: 'Is the server doing extra work?',
    alt: 'Plex showing two streams, zero transcodes, playback progress and a library shelf',
    detail: 'Two viewers are watching at once. Both streams use Direct Play. The server is sending 6.6 Mbps and doing no transcoding, so stream count alone would overstate the processing load.',
    design: 'The live panel pairs player details with library counts and a release calendar. Playback progress and network use sit together so the next place to look is clear when a stream stalls.',
    related: 'network', link: 'Check connection quality'
  },
  {
    id: 'dev', title: 'Development', question: 'What changed this week?',
    alt: 'Three repositories and a stacked chart of daily commits across two Git providers',
    detail: 'The sample covers three repositories, 36 commits and three open pull requests. The stacked bars separate Forgejo and GitHub. The list below the filters gives each change a title and time.',
    design: 'A scheduled collector takes a snapshot instead of asking both providers on every page visit. The timestamp shows how current the comparison is. Commit counts cover default branches.',
    related: 'operations', link: 'Compare seven days of site visits'
  },
  {
    id: 'office', title: 'Office', question: 'Who is working right now?',
    alt: 'A pixel art office with project rooms, desks, a recreation room and a pond',
    detail: 'Four of twelve desks are working. Look for the small activity bubbles above the characters. In the running portal, idle characters can visit the rec room and head back when work resumes.',
    design: 'The floor plan turns brief status reports into movement. Desks show the latest activity without showing a transcript. A missing signal has its own state so it cannot be mistaken for an idle desk.',
    related: 'dev', link: 'Look at repository activity'
  },
  {
    id: 'tasks', title: 'Scheduled tasks', question: 'Did the job run where it should?',
    alt: 'A schedule table showing archive-index failed on atlas at 6:02 PM',
    detail: 'Find archive-index in the first row. Its assigned host and execution host both say atlas. The job ran where expected but failed. The next run is due at 6:30 PM.',
    design: 'The assignment comes from a saved inventory. Execution comes from the observed run. Keeping those columns separate helps distinguish a scheduling surprise from a job that failed after starting.',
    related: 'hosts', link: 'Inspect atlas in the host list'
  },
  {
    id: 'updates', title: 'Updates', question: 'Which image should get reviewed first?',
    alt: 'An image review table with an external gateway raised from Medium to High priority',
    detail: 'Three images have newer tags. The gateway stands out because its external exposure raises its review priority from Medium to High. The original severity counts remain visible beside it.',
    design: 'Home matches advisory reports to deployed image digests. A newer tag and a package fix are separate signals. The tag alone cannot tell you whether that build includes the fix.',
    related: 'security', link: 'Explore the security map'
  },
  {
    id: 'security', title: 'Security', question: 'What does a dot represent?',
    alt: 'A world map of synthetic firewall, web application firewall, CrowdSec and visitor counts',
    detail: 'Color identifies the source and size represents volume. Web sessions share the map with firewall events, application firewall events and CrowdSec decisions. A visit and a block mean different things.',
    design: 'The map uses approximate locations and aggregated counts. Several layers can describe the same activity, so adding them together would overcount. All locations in this example are simulated.',
    related: 'operations', link: 'See visits grouped by website'
  },
  {
    id: 'network', title: 'Network', question: 'Can the lab reach the internet?',
    alt: 'A WAN history chart alongside three successful independent connectivity probes',
    detail: 'The gateway reports a 1,000 Mbps link. The lines show actual traffic and latency over time. On the right, all three independent targets responded and the DNS check passed.',
    design: 'A fast link can coexist with a DNS failure. The portal keeps the two checks separate and breaks incident timelines at gaps in sampling.',
    related: 'overview', link: 'Compare public monitor status'
  },
  {
    id: 'operations', title: 'Operations', question: 'Which sites drew steady traffic?',
    alt: 'A seven-day heat map with totals and sparklines for twelve sample websites',
    detail: 'Field Notes leads with 398 visits, just ahead of Photo Journal at 390. Their daily peaks fall on different days. Read across a row to see the pattern behind its weekly total.',
    design: 'This is the Websites tab. I paired the daily cells with a sparkline so a busy day is easy to spot. The final column of daily counts may still be accumulating.',
    related: 'security', link: 'See the geographic view'
  },
  {
    id: 'storage', title: 'Storage', question: 'Where is space running low?',
    alt: 'Two healthy storage volumes with available capacity, traffic and CPU and memory meters',
    detail: 'Volume 1 is 62.3% full with 3.02 TiB available. Volume 2 has 5.35 TiB free. Both grew by 2 GiB in this window. The network chart below shows how busy the storage server was.',
    design: 'Home separates shared volumes from node root filesystems. Several Kubernetes claims can use the same filesystem, so summing their reported capacity would count the same space more than once.',
    related: 'hosts', link: 'Compare the node filesystems'
  }
];
