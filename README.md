# SalesLens — AI Meeting Intelligence

> Serverless AI-powered sales conversation analysis using Amazon Bedrock, Google Meet and Attendee.

![Node.js](https://img.shields.io/badge/Node.js-Backend-339933?logo=node.js&logoColor=white) ![React](https://img.shields.io/badge/React-Dashboard-61DAFB?logo=react&logoColor=black) ![AWS](https://img.shields.io/badge/AWS-Serverless-FF9900) ![Amazon Bedrock](https://img.shields.io/badge/Amazon%20Bedrock-Generative%20AI-232F3E)

## Overview

SalesLens is a working, AWS-deployed proof of concept that converts sales meeting transcripts into structured, actionable insights. It is designed to help sales teams identify customer sentiment, buying signals, objections, prospect quality and suggested next actions without manually reviewing every conversation.

## Key capabilities

- Submit a Google Meet URL and provision a meeting bot through Attendee.
- Capture and process meeting transcripts after the call.
- Receive event-driven completion notifications through an authenticated webhook.
- Generate structured conversation insights with Amazon Bedrock (Amazon Nova Micro).
- Evaluate buying intent using weighted business metrics.
- Store and retrieve meeting analysis through DynamoDB and a React dashboard.
- Support an on-demand refresh action rather than continuous client polling.
- Deploy AWS infrastructure using AWS SAM and PowerShell scripts.

## Architecture

```mermaid
flowchart TD
    U[User] --> UI[React dashboard<br/>Amazon S3 + CloudFront]
    UI --> GW[Amazon API Gateway]
    GW --> API[API Lambda<br/>JWT authentication and bot management]
    API --> AT[Attendee meeting bot]
    AT --> GM[Google Meet]
    AT -->|Post-processing webhook| GW
    GW --> WH[Webhook Lambda<br/>HMAC signature validation]
    WH -->|Asynchronous invocation| AN[Analysis Lambda]
    AN -->|Retrieve transcript| AT
    AN -->|Converse API| BR[Amazon Bedrock<br/>Nova Micro]
    AN -->|Persist structured insights| DB[(Amazon DynamoDB)]
    API -->|Read meeting results| DB
```

### Processing workflow

1. An authenticated user submits a meeting URL from the dashboard.
2. The API Lambda creates a meeting bot using Attendee's API.
3. Attendee joins the meeting and processes the transcript.
4. The webhook Lambda validates the event's HMAC signature and initiates asynchronous analysis.
5. The analysis Lambda obtains the transcript and requests structured insights from Amazon Bedrock.
6. Analysis results are persisted in DynamoDB and made available to the dashboard through the API.

This event-driven design avoids continuous polling and separates webhook handling from longer-running AI analysis.

## AI analysis and scoring

| Business metric | Weight |
| --- | ---: |
| Product interest | 30% |
| Purchase intent | 25% |
| Budget discussion | 20% |
| Follow-up commitment | 15% |
| Objections / concerns | 10% |
| **Total** | **100%** |

The analysis includes sentiment and its rationale, buying signals, concerns, prospect quality, a weighted score and recommended next actions. The score is a heuristic indicator of buying intent, not a calibrated conversion probability or a substitute for human judgment.

## Technology stack

| Layer | Technologies |
| --- | --- |
| Frontend | React.js, Vite, JavaScript, CSS |
| Backend | Node.js, AWS Lambda, Amazon API Gateway |
| Generative AI | Amazon Bedrock, Amazon Nova Micro, Converse API |
| Meeting integration | Attendee API, Google Meet, webhooks |
| Persistence | Amazon DynamoDB |
| Hosting | Amazon S3, Amazon CloudFront |
| Security | JWT, HMAC webhook validation, AWS IAM |
| Infrastructure as Code | AWS SAM, AWS CloudFormation |
| Deployment | AWS CLI, SAM CLI, PowerShell |

## Repository layout

```text
.
├── backend/
│   ├── api.mjs
│   ├── webhook.mjs
│   ├── worker.mjs
│   ├── services.mjs
│   ├── core.mjs
│   ├── core.test.mjs
│   └── package.json
├── frontend/
│   └── src/
│       ├── main.jsx
│       └── style.css
├── template.yaml
├── deploy.ps1
├── cleanup.ps1
├── .env.example
└── README.md
```

## API reference

| Method | Route | Purpose |
| --- | --- | --- |
| POST | `/login` | Authenticate and obtain a JWT |
| POST | `/meetings` | Create a meeting bot |
| GET | `/meetings` | List meetings |
| GET | `/meetings/{id}` | Retrieve a meeting and its analysis |
| POST | `/meetings/{id}/refresh` | Request an on-demand refresh |
| POST | `/webhooks/attendee` | Receive Attendee webhook events |

Refer to the implementation for request schemas, authorization and response formats.

## Setup and deployment

### Prerequisites

- Node.js and npm (the original deployment used Node.js 24 locally)
- AWS CLI configured with an authorized AWS account
- AWS SAM CLI
- Access to Amazon Bedrock and the configured Nova model in the deployment region
- Attendee account, API credentials and webhook configuration
- PowerShell for the included deployment scripts

```powershell
git clone https://github.com/vinayak29iyer/saleslens-ai-meeting-intelligence.git
cd saleslens-ai-meeting-intelligence
Copy-Item .env.example .env
```

Configure the variables defined in `.env.example` with your own values. Never commit the populated `.env` file. Inspect `template.yaml` and `deploy.ps1` to confirm region, configuration and permissions before deployment.

```powershell
sam validate
sam build
powershell -ExecutionPolicy Bypass -File .\deploy.ps1
```

Configure the Attendee webhook to use the deployed webhook endpoint and matching signing secret as required by the integration. The original deployment used `ap-southeast-2`. AWS and Attendee usage may incur charges.

## Tests

```powershell
cd backend
npm install
npm test
```

The original project validation covered login tokens, URL allowlisting, transcript ordering, completion after transcription, weighted scoring and webhook signature verification. Run the tests again against the version being published.

## Security and production considerations

- Keep API keys, JWT secrets, webhook signing secrets and demo credentials out of Git.
- Use AWS IAM roles and least-privilege permissions; use managed secret storage for production.
- Validate signed webhook events and design for duplicates, retries and out-of-order delivery.
- Obtain appropriate participant notice and consent before recording or transcribing meetings. Apply retention policies and restrict access to transcripts and analysis.
- Treat transcript content as untrusted input; validate AI outputs and avoid relying on the model for authorization or irreversible decisions.
- The application is a proof of concept. Production rollout requires load testing, monitoring, cost controls, robust authentication and privacy review.

## Demo

A working version was deployed to AWS using SAM. Demo access can be provided on request; live credentials and private meeting data are intentionally excluded from this repository.

## Potential enhancements

- Enterprise SSO and role-based access control
- CRM integration and sales team analytics
- Durable queue-based processing for high-volume workloads
- Model evaluation, usage monitoring and cost optimization
- Redaction of sensitive transcript content

## Author

**Vinayak Iyer** — Solution Architect | Cloud-native applications | Generative AI

[GitHub](https://github.com/vinayak29iyer)
