const base = ({ id, cik }) => `/Archives/edgar/data/${Number(cik)}/${id.replaceAll('-', '')}`;
export const filingPath = (entry) => `${base(entry)}/primary_doc.xml`;
export const fullTextPath = (entry) => `/Archives/edgar/data/${Number(entry.cik)}/${entry.id}.txt`;
export const folderPath = (entry) => `${base(entry)}/${entry.id}-index.htm`;
