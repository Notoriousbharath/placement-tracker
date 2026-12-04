/** Realistic job descriptions used by the engine tests. */

export const JAVA_BACKEND = {
  title: 'Senior Java Backend Developer',
  company: 'PayFlow Technologies',
  text: `About the role
We are looking for a backend engineer to build scalable, high-traffic systems for our payments platform.

Responsibilities
• Design and develop RESTful APIs using Java 17 and Spring Boot
• Build microservices with Spring Cloud and communicate via Kafka
• Write unit tests with JUnit and Mockito
• Work with PostgreSQL / MySQL and optimize queries
• Deploy on AWS/Azure/GCP using Docker and Kubernetes

Requirements
• 4+ years of experience in Java development
• Strong in Core Java, multithreading and Collections
• Hands-on with Hibernate/JPA and Spring Data JPA
• Experience with Maven or Gradle
• Good understanding of Design Patterns and SOLID principles
• Familiarity with CI/CD pipelines (Jenkins)

Nice to have
• Experience with Redis
• Knowledge of Apache Camel and Keycloak
• Exposure to Liquibase or Flyway for database migrations

PayFlow is an equal opportunity employer. Our office is located in Bengaluru.`,
};

export const REACT_FRONTEND = {
  title: 'Frontend Engineer (React)',
  company: 'Pixelcraft',
  text: `What you'll do
- Build responsive, accessible UIs with React and TypeScript
- Manage global state with Redux Toolkit or Zustand
- Use React Query for server state and React Router for navigation
- Style with Tailwind CSS; we also have legacy SCSS
- Write tests with Jest and React Testing Library; E2E with Cypress or Playwright
- Optimize performance (Core Web Vitals, code splitting)

What we're looking for
- 2-4 years of professional frontend experience
- Strong JavaScript (ES6+), HTML5 and CSS3
- Experience with Vite or Webpack
- Familiarity with REST APIs and Git

Bonus points
- Next.js and server-side rendering
- Storybook
- Experience with GraphQL is a plus`,
};

export const FULL_STACK = {
  title: 'Full Stack Developer - Node.js / React',
  company: 'Shopwave',
  text: `We're a fast-growing D2C commerce startup.

Requirements:
1. 3+ years building web applications with Node.js, Express and React
2. Strong knowledge of MongoDB and PostgreSQL
3. Experience integrating payment gateways like Stripe or Razorpay
4. Implement authentication and authorization with JWT and OAuth2
5. Experience with any cloud platform (AWS, GCP or Azure)
6. Containerization with Docker; CI/CD with GitHub Actions
7. Real-time features using WebSockets
8. Good understanding of data structures and algorithms

Preferred:
- TypeScript, Next.js
- Experience with Redis caching`,
};

/** Naukri-style: short description + "Key Skills" chips appended by the extractor. */
export const NAUKRI_KEY_SKILLS = {
  title: 'Java Developer',
  company: 'Infosys',
  text: `Job description
Hiring for Java Developer with 3 to 6 yrs experience. Immediate joiners preferred.
Roles and Responsibilities
Develop and maintain enterprise applications using Java, Spring Boot, Microservices.
Desired Candidate Profile
Good communication skills. B.Tech / MCA.

Key Skills
Java, Spring Boot, Microservices, Hibernate, REST API, SQL, Kafka, Docker, Kubernetes, Jenkins, AWS, Angular, Keycloak`,
};

/**
 * Google-style Staff role as read from LinkedIn: location glued to the next heading
 * ("Canada.Minimum"), Google product names, and real security/LLM tooling terms.
 */
export const GOOGLE_STAFF = {
  title: 'Staff Software Engineer, Google Chat Client-Side',
  company: 'Google',
  text: `Google | Waterloo, ON, Canada.Minimum qualifications:
- Bachelor's degree or equivalent practical experience.
- 8 years of experience in software development with Java or C++.
- Experience with web security, including Content Security Policy and Subresource Integrity.
Preferred qualifications:
- Experience with end-to-end encryption (E2EE) and key management services such as KMS.
- Experience with Keycloak, Langfuse or Apache Camel.
- Experience with TypeScript and React.
About the job
Google Chat is used by millions of people. As a Staff engineer on the Google Chat team you will partner with Google DeepMind to build new Chat experiences, and create content that keeps users safe. Our team ships features to Google Chat.`,
};

/** No standard headings, informal wording, phrase-only requirements. */
export const UNUSUAL_WORDING = {
  title: 'Backend Engineer, Money Movement',
  company: 'Ledgerly',
  text: `Who we are: a fintech startup processing millions of transactions a day.

The gig
You'll own our money-movement backend end to end. Our stack is Golang plus Postgres, with a sprinkle of Python for tooling. We ship to prod many times a day through automated deployments and keep our infra in code (Terraform).

You'll thrive here if you
- have shipped secure APIs that handle real money (payment integration experience matters)
- are comfortable with message queues and event-driven design
- care about version control hygiene and writing tests first (test-driven)
- can reason about distributed systems
- have 5 or more years writing production software

It'd be lovely if you've also played with Kubernetes or have some React chops.`,
};
