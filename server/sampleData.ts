import type { CareerLevel, CountryMarket } from '../shared/types.ts';

export const SAMPLE_RESUME_TEXT = `Elena Rivera
elena.rivera@example.com | (415) 555-0192 | San Francisco, CA | linkedin.com/in/elenarivera-eng

SUMMARY
I am a results-driven, passionate senior software engineer with strong team player skills and a proven track record of delivering innovative, cutting-edge web platforms across fast-paced environments.

EXPERIENCE
Senior Software Engineer | Northstar Logistics | Jan 2022 - Present
- Responsible for building backend APIs and services for the shipment tracking platform.
- Improved checkout webhook latency by 38% across 1.4M monthly shipments by replacing polling jobs with event-driven queues
- Helped various internal teams debug production incidents and migrate several legacy scripts to TypeScript.
- Mentored 4 junior engineers through weekly design reviews and pairing sessions.
- Worked on database performance tuning and query optimization for PostgreSQL reporting tables.

Software Engineer | Harborline Health | Jun 2019 - Dec 2021
- Developed React patient intake forms and Node.js REST APIs used by 42 clinics.
- Responsible for automating CI/CD deployment checks, cutting release regressions by 29%.
- Collaborated with product managers and QA engineers on sprint deliverables and feature rollouts.
- Worked on third-party EHR integrations and wrote technical documentation for new hires.

Junior Developer | Cobalt Studio | 05/2017 - 05/2019
- Built client marketing websites using HTML, CSS, and JavaScript.
- Participated in daily standups and bug triage meetings.

EDUCATION
B.S. in Computer Science | University of California, Davis | 2013 - 2017

SKILLS
TypeScript, React, Node.js, PostgreSQL, Docker, Kubernetes, Redis, GraphQL, AWS, CI/CD, Terraform, System Design

CERTIFICATIONS
AWS Certified Solutions Architect - Associate (2023)`;

export const SAMPLE_JOB_DESCRIPTION = `Senior Software Engineer — Platform Team
We are looking for a Senior Software Engineer to own high-throughput backend services and frontend tooling.
Required experience:
- Strong proficiency in TypeScript, Node.js, React, and PostgreSQL
- Production experience with Kubernetes, Docker, Redis, and AWS cloud infrastructure
- Designing event-driven architectures, REST APIs, and GraphQL services
- Automated testing, CI/CD pipelines, and observability (OpenTelemetry or Datadog)
- Technical mentorship, architecture reviews, and cross-functional collaboration with product and security teams
- Track record of improving system reliability, latency, and cost efficiency at scale`;

export const SAMPLE_METADATA: {
  title: string;
  originalFilename: string;
  targetRole: string;
  careerLevel: CareerLevel;
  countryMarket: CountryMarket;
} = {
  title: 'Elena Rivera — Senior Software Engineer (Sample)',
  originalFilename: 'elena_rivera_resume.pdf',
  targetRole: 'Senior Software Engineer',
  careerLevel: 'senior',
  countryMarket: 'US',
};
