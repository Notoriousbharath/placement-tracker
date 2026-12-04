import { describe, expect, it } from 'vitest';
import { analyze, keys, profileWith, req } from './helpers';

const detected = (text: string) => keys(analyze(text));

describe('Java vs JavaScript', () => {
  it('JavaScript does not match Java', () => {
    const k = detected('Strong JavaScript skills required.');
    expect(k).toContain('javascript');
    expect(k).not.toContain('java');
  });
  it('"Java Script" (with a space) is JavaScript', () => {
    const k = detected('Must know Java Script.');
    expect(k).toContain('javascript');
    expect(k).not.toContain('java');
  });
  it('Java and JavaScript together are both detected', () => {
    expect(detected('Experience in Java and JavaScript.')).toEqual(expect.arrayContaining(['java', 'javascript']));
  });
  it('Java/J2EE and Java 8', () => {
    expect(detected('Java/J2EE developer with Java 8.')).toEqual(expect.arrayContaining(['java', 'j2ee']));
  });
  it('Node.js does not produce a JS/JavaScript or .NET match', () => {
    const k = detected('Backend in Node.js and NodeJS.');
    expect(k).toContain('nodejs');
    expect(k).not.toContain('javascript');
    expect(k).not.toContain('dotnet');
  });
});

describe('React vs React Native', () => {
  it('React Native alone is not React', () => {
    const k = detected('React Native developer for our mobile app.');
    expect(k).toContain('react-native');
    expect(k).not.toContain('react');
  });
  it('React and React Native are both detected', () => {
    expect(detected('Experience with React and React-Native.')).toEqual(expect.arrayContaining(['react', 'react-native']));
  });
  it('ReactJS / React.js are React', () => {
    expect(detected('ReactJS or React.js')).toContain('react');
  });
});

describe('C, C++, C#, .NET', () => {
  it('C/C++ detects both C and C++', () => {
    const k = detected('Strong C/C++ programming skills.');
    expect(k).toEqual(expect.arrayContaining(['c', 'cpp']));
    expect(k).not.toContain('csharp');
  });
  it('C++ alone does not detect C or C#', () => {
    const k = detected('C++ developer, C++17.');
    expect(k).toContain('cpp');
    expect(k).not.toContain('c');
    expect(k).not.toContain('csharp');
  });
  it('C#/.NET Core and ASP.NET MVC', () => {
    const k = detected('C#/.NET Core developer with ASP.NET MVC.');
    expect(k).toEqual(expect.arrayContaining(['csharp', 'dotnet']));
    expect(k).not.toContain('cpp');
  });
  it('"Series C" funding is not the C language', () => {
    expect(detected('We are a Series C, profitable company using Java.')).not.toContain('c');
  });
  it('a .net domain is not .NET', () => {
    expect(detected('Visit careers.example.net for Python roles.')).not.toContain('dotnet');
  });
});

describe('Go only as a language', () => {
  it('Golang / Go developer / Go in a language list', () => {
    expect(detected('Golang experience.')).toContain('go');
    expect(detected('Hiring a Go developer.')).toContain('go');
    expect(detected('Languages: Java, Go, Python.')).toContain('go');
    // "Python or Go" is an any-one-of backend-language group that contains Go.
    expect(req(analyze('Python or Go.'), 'group:backend-lang')?.members).toEqual(['python', 'go']);
  });
  it('English uses of "go" are ignored', () => {
    for (const t of [
      'You will be the go-to person for Java.',
      'Ready to go live with Python.',
      'Go through the docs and learn Java.',
      'Java, Go-getter attitude.',
      "Let's go! Strong in Java.",
      'On the go, you will ship features.',
    ]) {
      expect(detected(t), t).not.toContain('go');
    }
  });
});

describe('Any-one-of groups', () => {
  it('AWS/Azure/GCP is satisfied by Azure alone', () => {
    const r = analyze('Requirements: Java. Experience with AWS/Azure/GCP.', profileWith(['java', 'azure']));
    expect(req(r, 'group:cloud')).toMatchObject({ status: 'have', satisfiedBy: 'Azure' });
    expect(req(r, 'aws')).toBeUndefined();
    expect(r.missingRequired).toHaveLength(0);
  });
  it('"any cloud" phrase is satisfied by GCP', () => {
    const r = analyze('Hands-on experience with any cloud.', profileWith(['gcp']));
    expect(req(r, 'group:cloud')?.status).toBe('have');
  });
  it('"AWS, Azure or GCP" forms a group', () => {
    const r = analyze('Experience with AWS, Azure or GCP.', profileWith(['gcp']));
    expect(req(r, 'group:cloud')?.status).toBe('have');
  });
  it('"AWS, Azure and GCP" without any "or"/trigger requires each one', () => {
    const r = analyze('We run on AWS, Azure and GCP.', profileWith([]));
    expect(keys(r)).toEqual(expect.arrayContaining(['aws', 'azure', 'gcp']));
    expect(req(r, 'group:cloud')).toBeUndefined();
  });
  it('"a framework such as React, Angular, Vue" is any-one-of', () => {
    const r = analyze('A modern framework such as React, Angular, Vue.', profileWith(['vue']));
    expect(req(r, 'group:fe-framework')?.status).toBe('have');
  });
  it('Jenkins or GitHub Actions; Maven/Gradle', () => {
    const r = analyze('CI with Jenkins or GitHub Actions. Build with Maven/Gradle.', profileWith(['github-actions', 'gradle']));
    expect(req(r, 'group:ci')?.status).toBe('have');
    expect(req(r, 'group:build-tool')?.status).toBe('have');
  });
  it('"databases such as MongoDB, Cassandra, and Redis" is one NoSQL any-one-of group', () => {
    const r = analyze('Experience with databases such as MongoDB, Cassandra, and Redis.', profileWith(['redis']));
    expect(req(r, 'group:nosql')).toMatchObject({
      status: 'have',
      satisfiedBy: 'Redis',
      importance: 'required',
      members: ['mongodb', 'cassandra', 'redis'],
    });
    expect(req(r, 'mongodb')).toBeUndefined();
    expect(req(r, 'cassandra')).toBeUndefined();
    expect(req(r, 'redis')).toBeUndefined();
    expect(r.missingRequired).toHaveLength(0);
  });
  it('"NoSQL databases such as MongoDB, Cassandra, and Redis" keeps only the listed members', () => {
    const r = analyze('NoSQL databases such as MongoDB, Cassandra, and Redis.', profileWith([]));
    expect(req(r, 'group:nosql')?.members).toEqual(['mongodb', 'cassandra', 'redis']);
    expect(req(r, 'group:nosql')?.status).toBe('missing');
  });
  it('partial group credit via a related skill', () => {
    const r = analyze('Experience with MySQL or Oracle.', profileWith(['postgresql']));
    expect(req(r, 'group:sql-db')).toMatchObject({ status: 'partial', via: 'PostgreSQL' });
  });
  it('a group is dropped when one member is separately required', () => {
    const r = analyze('Strong React skills.\nExperience with React/Angular/Vue.', profileWith([]));
    expect(req(r, 'react')?.importance).toBe('required');
    expect(req(r, 'group:fe-framework')).toBeUndefined();
  });
});

describe('Related skills (partial credit)', () => {
  it('Supabase → PostgreSQL', () => {
    expect(req(analyze('PostgreSQL required.', profileWith(['supabase'])), 'postgresql')).toMatchObject({
      status: 'partial',
      via: 'Supabase',
    });
  });
  it('MySQL ↔ PostgreSQL both ways', () => {
    expect(req(analyze('PostgreSQL', profileWith(['mysql'])), 'postgresql')?.status).toBe('partial');
    expect(req(analyze('MySQL', profileWith(['postgresql'])), 'mysql')?.status).toBe('partial');
  });
  it('Jest ↔ Vitest, Spring Boot → Spring', () => {
    expect(req(analyze('Vitest', profileWith(['jest'])), 'vitest')?.status).toBe('partial');
    expect(req(analyze('Jest', profileWith(['vitest'])), 'jest')?.status).toBe('partial');
    expect(req(analyze('Spring Framework', profileWith(['spring-boot'])), 'spring')?.status).toBe('partial');
  });
});

describe('Required vs preferred', () => {
  it('"is a plus" inline makes the sentence preferred', () => {
    const r = analyze('Java required. Docker is a plus.');
    expect(req(r, 'java')?.importance).toBe('required');
    expect(req(r, 'docker')?.importance).toBe('preferred');
  });
  it('headings switch modes, and bullets like "Experience with X" do not reset them', () => {
    const r = analyze('Good to have:\n- Experience with Kubernetes\n- Redis\nRequirements\n- Java');
    expect(req(r, 'kubernetes')?.importance).toBe('preferred');
    expect(req(r, 'redis')?.importance).toBe('preferred');
    expect(req(r, 'java')?.importance).toBe('required');
  });
  it('one-line "Nice to have: GraphQL, Redis"', () => {
    const r = analyze('Must have: Java\nNice to have: GraphQL, Redis');
    expect(req(r, 'graphql')?.importance).toBe('preferred');
    expect(req(r, 'java')?.importance).toBe('required');
  });
  it('a skill both required and preferred counts as required', () => {
    const r = analyze('Requirements: Docker\nPreferred: Docker, Kubernetes');
    expect(req(r, 'docker')?.importance).toBe('required');
  });
  it('"Preferred Qualifications" heading (Google style)', () => {
    const r = analyze('Minimum qualifications:\nJava\n\nPreferred qualifications:\nKotlin');
    expect(req(r, 'kotlin')?.importance).toBe('preferred');
  });
});

describe('Other word-boundary traps', () => {
  it('SQL is not found inside PostgreSQL/MySQL/NoSQL', () => {
    expect(detected('PostgreSQL, MySQL and NoSQL stores.')).not.toContain('sql');
  });
  it('"solid understanding" is not SOLID principles', () => {
    expect(detected('A solid understanding of Java.')).not.toContain('solid');
    expect(detected('Knowledge of SOLID principles.')).toContain('solid');
  });
  it('"rest of the team" is not REST', () => {
    expect(detected('Work with the rest of the team on Java.')).not.toContain('rest-api');
    expect(detected('Build RESTful services.')).toContain('rest-api');
  });
  it('Express as an English word is ignored', () => {
    expect(detected('Express your ideas clearly. Java.')).not.toContain('express');
  });
  it('webhooks is not React Hooks; GitHub Actions is not just Git', () => {
    const k = detected('Handle webhooks; CI with GitHub Actions.');
    expect(k).toContain('webhooks');
    expect(k).not.toContain('react-hooks');
    expect(k).toContain('github-actions');
  });
});
