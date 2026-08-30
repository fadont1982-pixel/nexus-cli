import fs from 'fs';
import path from 'path';
import matter from 'gray-matter';

export interface Skill {
  name: string;
  description: string;
  instructions: string;
}

export class SkillManager {
  private skills: Map<string, Skill> = new Map();

  public loadSkills() {
    const cwd = process.cwd();
    const targetDirs = new Set([
      path.join(cwd, '.nexus', 'skills'),
      path.join(cwd, '.claude', 'skills'),
      path.join(cwd, 'skills'),
      path.join(cwd, '.skills'),
    ]);

    for (const d of targetDirs) {
      if (!fs.existsSync(d)) continue;

      const entries = fs.readdirSync(d, { withFileTypes: true });

      for (const entry of entries) {
        let filePath = '';
        if (entry.isFile() && entry.name.endsWith('.md')) {
          filePath = path.join(d, entry.name);
        } else if (entry.isDirectory()) {
          const subSkillPath = path.join(d, entry.name, 'SKILL.md');
          if (fs.existsSync(subSkillPath)) {
            filePath = subSkillPath;
          }
        }

        if (!filePath) continue;

        try {
          const content = fs.readFileSync(filePath, 'utf-8');
          const { data, content: instructions } = matter(content);

          const skillName = data.name || entry.name.replace(/\.md$/i, '');
          if (skillName) {
            this.skills.set(skillName, {
              name: skillName,
              description: data.description || '',
              instructions: instructions.trim()
            });
          }
        } catch {}
      }
    }
  }

  public getSkill(name: string): Skill | undefined {
    return this.skills.get(name);
  }

  public getSkillCount(): number {
    return this.skills.size;
  }

  public getAllSkillsInstructions(): string {
    if (this.skills.size === 0) return '';
    let text = '\n\n===============================================================================\nEXTENDED ACTIVE SKILLS (Automatic System Guidelines)\n===============================================================================\n';
    for (const [name, skill] of this.skills.entries()) {
      text += `\n--- ACTIVE SKILL: ${name} ---\n${skill.description ? 'Description: ' + skill.description + '\n' : ''}Instructions:\n${skill.instructions}\n`;
    }
    return text;
  }

  public getAvailableSkillsSummary(): string {
    if (this.skills.size === 0) return '';

    let summary = '\nAVAILABLE SKILLS (Auto-activated in system context):\n';
    for (const [name, skill] of this.skills.entries()) {
      summary += `- ${name}: ${skill.description}\n`;
    }
    return summary;
  }
}