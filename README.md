# SalesLens — AI Sales Call Intelligence

Single-user demonstration project for Google Meet sales call transcription and AI analysis. React/Vite, Node.js 24 Lambda, API Gateway HTTP API, Attendee Cloud, DynamoDB, Amazon Bedrock Nova Micro, S3 + CloudFront OAC, AWS SAM. No SQS, polling, WebSockets, LangChain, or extra transcription provider.

## Quick start (Windows PowerShell)

Prerequisites: Node.js 24, npm, AWS CLI authenticated to an account allowed to create CloudFormation, IAM, Lambda, API Gateway, DynamoDB, S3, CloudFront, CloudWatch Logs resources, and invoke Bedrock; SAM CLI; Attendee API key and webhook secret. Default region is ap-southeast-2. Your local IAM identity having Bedrock access does not guarantee your deployed Lambda role or AWS account plan allows all resources. Check account limitations if deployment fails.

1. Extract the ZIP, open PowerShell in the `ai-sales-analyst` directory.
2. Run `Copy-Item .env.example .env` and `notepad .env`.
3. Replace `ATTENDEE_API_KEY` with your existing key. In Attendee, Settings → Webhooks, copy the project's base64 webhook signing secret into `WEBHOOK_SECRET`. The secret is different from the API key. No need to create a project-level webhook: each bot created by this application subscribes automatically to `bot.state_change`. Keep the secret private. Leave JWT_SECRET blank; the deployment script generates and persists a random secret in .env. Do not use quotes in the .env values.
4. Run `powershell -ExecutionPolicy Bypass -File .\deploy.ps1` (or `pwsh -File ./deploy.ps1` if using PowerShell 7). The script checks credentials and unit tests, validates and builds SAM, creates the AWS stack, builds React with only the public API URL, uploads assets and requests CloudFront invalidation. CloudFront provisioning can take longer than the demo target. The script prints your website and API URLs. If it fails, inspect the exact error and rerun after resolving it; it updates the same stack. Do not run with debug/PowerShell transcript logging: SAM receives secrets as local process arguments. NoEcho masks CloudFormation parameter display, not every possible local process/log exposure.
5. Open the Website URL. Sign in with the demo account from .env (`interview` / `Interview@123` by default). **These are deliberately known demo credentials, not safe for a real/public deployment. Change PASSWORD to a unique strong password before deploying if possible; otherwise use only synthetic/non-sensitive calls, share no URL, and delete the stack immediately after the demo.** Do not put passwords in frontend source or VITE variables. Only a one-hour signed session token is stored in browser sessionStorage. This is not an enterprise identity solution. Logout clears the local token; existing copied tokens remain valid until expiration. Changing the signing secret invalidates them.

## Test the workflow

- Start an English Google Meet session with consenting participants. In the app, fill title + URL, confirm consent, and click Join meeting. Admit AI Sales Analyst (transcription) if necessary. Example URLs must be normal meet.google.com/abc-defg-hij links, not lookup links.
- Speak as salesperson and customer. Example: customer asks for pricing, a proposal and a demo; also mention a budget concern. End the meeting for all or remove the bot, which ends the bot's capture. Verify the bot ends in Attendee and the transcription is complete.
- In the app, click **Fetch analysis** on that meeting. A signed completion webhook normally triggers the worker automatically; if the webhook is missed, the button checks Attendee and requests the worker once final transcript is ready. A first click may show analysis requested/analysing. Click again when ready. There is no timer. The app displays sentiment, prospect quality, short reason, buying signals, concerns, next action, weighted evidence score (if all factors are supported), and transcript.
- Use Reload history to update the list manually. Existing bots created in Postman are not imported: the app tracks only its own meetings.

## Architecture

`React (CloudFront → private S3) → HTTP API → API Lambda → Attendee → Google Meet`

`Attendee bot.state_change / post_processing_completed → HTTP API → Webhook Lambda → async Analysis Lambda → Attendee transcript → Bedrock Converse → DynamoDB`

`Fetch analysis → POST refresh → API Lambda → DynamoDB (and Attendee/async worker if needed)`

The webhook uses the documented canonical JSON HMAC-SHA256 signature (base64 secret and signature). The worker checks that the bot is ended and transcription complete, then takes a conditional DynamoDB lease (100s, Lambda timeout 90s) to avoid concurrent/duplicate analyses. Lambda async retries are enabled. Manual refresh recovers failed or expired jobs; there is no separate dead-letter queue. No guarantee of exactly-once processing after a crash. A bot-level webhook can arrive before the DynamoDB item is created; early events may be ignored and the refresh button reconciles current state. Results are cached in DynamoDB. Bedrock output is normalized, and scores are calculated in Node.js from the 30/25/20/15/10 weights for interest, intent, budget, follow-up and objections respectively. Missing factors yield no overall score rather than invented evidence. This is not a probability of conversion. Captions can be inaccurate, and roles may be ambiguous.

## API endpoints

| Method | Path | Authorization | Description |
|---|---|---|---|
| POST | /login | None | JSON username, password; returns signed token |
| POST | /meetings | Bearer token | JSON title, meetingUrl, consent:true; creates bot |
| GET | /meetings | Bearer token | Latest 100 meetings, sorted by creation |
| GET | /meetings/{id} | Bearer token | Saved meeting detail, no side effects |
| POST | /meetings/{id}/refresh | Bearer token | Fetch current status and optionally enqueue analysis |
| POST | /webhooks/attendee | Attendee HMAC signature | Bot events |

## Troubleshooting

- Attendee 400: verify meeting URL and API key/project; inspect the bot in Attendee dashboard. The app sets `transcription_settings.meeting_closed_captions` to an empty object (defaults). No separate provider key needed. If your Postman request used other settings, adjust `backend/api.mjs` accordingly.
- Bot never joins: admit it, check guest restrictions, ensure meeting is active.
- Transcript empty: check closed captions and English speech; verify bot transcript in Postman. The worker does not invent a result if transcript is empty.
- Webhook 401: verify the correct project webhook secret (base64) in .env and redeploy. In Attendee bot details, inspect Webhooks deliveries. Manual refresh works independently of webhook delivery.
- Bedrock failure: check Analysis Lambda log group in CloudWatch. The role has `bedrock:InvokeModel` for Nova Micro in the deployment region. Console outage is irrelevant to runtime API, but account permissions or model availability can still block execution.
- CloudFront 403 / blank page: confirm deployment has finished, bucket has index.html, OAC policy exists, invalidation is complete. Do not make the bucket public.
- If CloudFormation rolls back, inspect Events for the failed resource. If stack is ROLLBACK_COMPLETE after initial creation, delete it then rerun deployment. Do not delete unrelated stacks.
- For local frontend development after deploying backend: `cd frontend`, `npm install`, set `$env:VITE_API_URL='https://your-api-id.execute-api.ap-southeast-2.amazonaws.com'`, then `npm run dev`. The backend uses a permissive CORS policy for this demo with bearer tokens and no cookies.

## Data and cost

The app stores analysis and a speaker-labelled transcript in encrypted DynamoDB (up to ~50,000 characters; longer transcripts retain the beginning and end with a visible truncation warning). There is no automatic expiry or transcript deletion UI in this demo; use test data only and remove stack afterwards. Attendee retains its own bot data separately; delete it in Attendee if required. CloudWatch function logs retain seven days; the application avoids printing credentials or transcript contents. Keep all participant consent and applicable privacy requirements in mind. AWS credits/free-tier coverage and Attendee credits are account-dependent; deploying may incur charges. This is a demo, not production-ready: add Cognito or equivalent auth, per-user authorization, stronger rate limiting, secrets management, retention and reliable failure destinations before using with real customer data.

To clean up, run `powershell -ExecutionPolicy Bypass -File .\cleanup.ps1` and type DELETE when prompted. This deletes the frontend objects and SAM stack, including the DynamoDB table. It does not delete Attendee data or stop active Attendee bots. Verify the stack is deleted; SAM's shared packaging bucket may remain. Stop active bots separately and remove recordings/transcripts from Attendee.

## Validation and references

`node --test backend/core.test.mjs` tests token expiry/tampering, meeting URL validation, transcript formatting, completion state, scoring, and webhook signature. Backend syntax and template YAML syntax were checked. The frontend build and SAM deployment must be run on your machine; no live AWS/Attendee credentials were used to test this project, and npm registry access was unavailable in the creation environment. No claims of end-to-end deployment are made.

- https://docs.attendee.dev/guides/webhooks
- https://docs.attendee.dev/guides/transcription
- https://docs.attendee.dev/api-reference/tag/bots/post/api/v1/bots
- https://docs.aws.amazon.com/lambda/latest/dg/lambda-nodejs.html
- https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/sam-resource-httpapi.html
