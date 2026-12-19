import { skills, sharedSkillDocs } from './skills.js';
import { scripts } from './scripts.js';
import { references } from './references.js';
import { configFiles } from './config.js';
import { guardrail } from './guardrail.js';
import { symlinks } from './symlinks.js';
import { checklists } from './checklists.js';
import { ethos } from './ethos.js';
import { agents } from './agents.js';
import { rules } from './rules.js';
import { facilitateTemplates } from './facilitate-templates.js';

export function getTemplates(config) {
  return [
    ...configFiles(config),
    ...ethos(config),
    ...skills(config),
    ...sharedSkillDocs(config),
    ...symlinks(config),
    ...scripts(config),
    ...references(config),
    ...guardrail(config),
    ...checklists(config),
    ...agents(config),
    ...rules(config),
    ...facilitateTemplates(config),
  ];
}
