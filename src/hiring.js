// Counts a company's open jobs, from the public addresses its job board publishes for this. No key is needed.
const JOBS = {
  Ashby: {
    find: /(?:jobs\.ashbyhq\.com|api\.ashbyhq\.com\/posting-api\/job-board)\/([^/?#"'\s<>\\]+)/i,
    page: (name) => `https://jobs.ashbyhq.com/${name}`, url: (name) => `https://api.ashbyhq.com/posting-api/job-board/${name}`,
    read: (data) => data.jobs.filter((job) => job.isListed !== false).map((job) => ({ title: job.title, team: job.department || job.team || '', place: job.location ?? '', posted: job.publishedAt ?? '' })),
  },
  Greenhouse: {
    find: /(?:job-boards|boards)(?:-api)?(?:\.eu)?\.greenhouse\.io\/(?:v1\/boards\/|embed\/job_board(?:\/js)?\?for=)?([\w-]+)/i,
    page: (name) => `https://boards.greenhouse.io/${name}`, url: (name) => `https://boards-api.greenhouse.io/v1/boards/${name}/jobs`,
    read: (data) => data.jobs.map((job) => ({ title: job.title, team: '', place: job.location?.name ?? '', posted: job.first_published ?? '' })),
  },
  Lever: {
    find: /jobs\.lever\.co\/([^/?#"'\s<>\\]+)/i,
    page: (name) => `https://jobs.lever.co/${name}`, url: (name) => `https://api.lever.co/v0/postings/${name}?mode=json`,
    read: (data) => data.map((job) => ({ title: job.text, team: job.categories?.department || job.categories?.team || '', place: job.categories?.location ?? '', posted: job.createdAt ? new Date(job.createdAt).toISOString() : '' })),
  },
};

const FUNCTIONS = [
  ['Engineering', /\b(?:engineer\w*|developer|software|devops|sre|architect|data scien\w+|machine learning|ml|ai research\w*|firmware|hardware|qa|technical lead|cto|robotics)\b/i],
  ['Sales', /\b(?:sales|account (?:executive|manager)|business development|sdr|bdr|partnerships?|go-to-market|gtm|revenue|solutions? consultant)\b/i],
  ['Marketing', /\b(?:marketing|growth|content|brand|communications|seo|demand gen\w*|community|pr manager)\b/i],
  ['Product and design', /\b(?:product (?:manager|owner|lead|designer)|head of product|designer|ux|ui|user research\w*)\b/i],
  ['Customer support', /\b(?:customer (?:success|support|experience)|support (?:engineer|specialist)|implementation|onboarding)\b/i],
  ['Science and clinical', /\b(?:scientist|clinical|biolog\w+|chemist\w*|laboratory|lab|regulatory affairs|medical|pharm\w+)\b/i],
  ['People and hiring', /\b(?:recruit\w+|talent|people|human resources|hr)\b/i],
  ['Finance and legal', /\b(?:finance|financial|accountant|accounting|controller|cfo|legal|counsel|compliance|risk)\b/i],
  ['Operations', /\b(?:operations|ops|supply chain|logistics|manufactur\w+|production|technician|office manager|chief of staff|executive assistant)\b/i],
];
export const jobFunction = (title) => FUNCTIONS.find(([, rule]) => rule.test(title))?.[0] ?? 'Other';

/** texts: careers link, links on the site, or the source of the careers page. */
export function findJobBoard(texts) {
  for (const text of texts) for (const [board, { find }] of Object.entries(JOBS)) {
    const name = text?.match(find)?.[1];
    if (name && !/^(?:embed|v1|api|static|assets|js)$/i.test(name)) return { board, name };
  }
  return null;
}

export async function readJobs(web, { board, name }, today) {
  const jobs = JOBS[board].read(JSON.parse((await web.get(JOBS[board].url(name), { days: 1 })).text));
  const recent = new Date(Date.parse(today) - 30 * 86_400_000).toISOString().slice(0, 10);
  const teams = {};
  for (const job of jobs) teams[jobFunction(job.title)] = (teams[jobFunction(job.title)] ?? 0) + 1;
  return {
    board, url: JOBS[board].page(name), open: jobs.length, checked: today,
    newLast30Days: jobs.every((job) => job.posted) ? jobs.filter((job) => job.posted.slice(0, 10) >= recent).length : null,
    teams: Object.entries(teams).sort((a, b) => b[1] - a[1]),
    titles: jobs.sort((a, b) => b.posted.localeCompare(a.posted)).slice(0, 12).map((job) => job.title),
  };
}
