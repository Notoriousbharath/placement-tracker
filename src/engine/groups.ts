/**
 * "Any one of" groups: interchangeable skills. When a JD lists several members of the same
 * group as alternatives ("AWS/Azure/GCP", "Jenkins or GitHub Actions", "a framework such as
 * React, Angular or Vue"), having ANY one of them counts as a full match.
 */
export interface SkillGroup {
  id: string;
  name: string;
  members: string[];
}

export const GROUPS: SkillGroup[] = [
  { id: 'cloud', name: 'Cloud platform', members: ['aws', 'azure', 'gcp'] },
  { id: 'state-mgmt', name: 'State management', members: ['redux', 'context-api', 'zustand', 'mobx', 'react-query'] },
  { id: 'fe-framework', name: 'Frontend framework', members: ['react', 'angular', 'vue', 'svelte', 'nextjs'] },
  { id: 'sql-db', name: 'Relational database', members: ['postgresql', 'mysql', 'oracle', 'sql-server', 'sqlite', 'supabase'] },
  { id: 'nosql', name: 'NoSQL database', members: ['mongodb', 'dynamodb', 'cassandra', 'redis', 'firebase', 'elasticsearch'] },
  { id: 'mq', name: 'Message queue / streaming', members: ['kafka', 'rabbitmq', 'jms', 'sqs-sns'] },
  { id: 'ci', name: 'CI/CD tool', members: ['jenkins', 'github-actions', 'gitlab-ci', 'azure-devops', 'cicd'] },
  { id: 'iac', name: 'Infrastructure as code', members: ['terraform', 'cloudformation', 'ansible'] },
  { id: 'build-tool', name: 'Java build tool', members: ['maven', 'gradle'] },
  { id: 'js-test', name: 'JS testing framework', members: ['jest', 'vitest', 'mocha', 'react-testing-library'] },
  { id: 'e2e', name: 'E2E testing tool', members: ['cypress', 'playwright', 'selenium'] },
  {
    id: 'backend-lang',
    name: 'Backend language',
    members: ['java', 'python', 'go', 'nodejs', 'csharp', 'kotlin', 'ruby', 'php', 'scala', 'rust', 'cpp'],
  },
  { id: 'backend-framework', name: 'Backend framework', members: ['spring-boot', 'express', 'nestjs', 'django', 'flask', 'fastapi', 'rails', 'laravel', 'dotnet'] },
  { id: 'css-framework', name: 'CSS framework / UI library', members: ['tailwind', 'bootstrap', 'mui', 'styled-components', 'scss', 'ui-libs'] },
  { id: 'mobile-cross', name: 'Cross-platform mobile', members: ['react-native', 'flutter'] },
  { id: 'bundler', name: 'Build tool / bundler', members: ['vite', 'webpack'] },
  { id: 'hosting', name: 'Hosting platform', members: ['vercel', 'netlify', 'heroku', 'aws', 'azure', 'gcp'] },
  { id: 'bi', name: 'BI tool', members: ['power-bi', 'tableau'] },
  { id: 'ml-framework', name: 'ML framework', members: ['tensorflow', 'pytorch', 'scikit-learn'] },
];

export const GROUP_BY_ID: Record<string, SkillGroup> = Object.fromEntries(GROUPS.map((g) => [g.id, g]));
