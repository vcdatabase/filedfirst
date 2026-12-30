// Names as people write them, and the address they get. Used by the website, the panel and the counts.
export const slugOf = (text) => text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const NAMES = {
  'AI/ML': 'AI', 'SaaS/Software': 'SaaS', HealthTech: 'Health tech', DeepTech: 'Deep tech', BioTech: 'Biotech', ClimateTech: 'Climate tech', 'Developer Tools': 'Developer tools', 'Digital Health': 'Digital health', MedTech: 'Medtech', 'Defense Tech': 'Defense tech',
  'Clean Energy': 'Clean energy', 'Autonomous Systems': 'Autonomous systems', 'Supply Chain': 'Supply chain', 'Drug Discovery': 'Drug discovery', 'Computer Vision': 'Computer vision', FoodTech: 'Food tech', MarTech: 'Marketing tech', SpaceTech: 'Space tech', RetailTech: 'Retail tech',
  RegTech: 'Regtech', InsurTech: 'Insurtech', PropTech: 'Proptech', HRTech: 'HR tech', ConTech: 'Construction tech', WealthTech: 'Wealthtech', 'Energy Storage': 'Energy storage', LegalTech: 'Legal tech', GovTech: 'Govtech', AgTech: 'Agtech', 'Precision Medicine': 'Precision medicine',
  EdTech: 'Edtech', 'Fraud Prevention': 'Fraud prevention', 'Quantum Computing': 'Quantum computing', 'Industrial Tech': 'Industrial tech', D2C: 'Direct to consumer', Cloud: 'Cloud software', Infrastructure: 'Infrastructure software', Media: 'Media', 'Edge AI': 'Edge AI',
};
export const marketName = (name) => NAMES[name] ?? name;
/** For the middle of a sentence: "fintech startups", but "AI startups". */
export const inline = (name) => (/^(?:AI|SaaS|IoT|HR|Edge AI|Generative AI)\b/.test(name) ? name.replace(/^Generative/, 'generative').replace(/^Edge/, 'edge') : name.charAt(0).toLowerCase() + name.slice(1));
export const placeName = (p) => (/^(?:United|Netherlands)/.test(p.name) ? `the ${p.name}` : p.name);
