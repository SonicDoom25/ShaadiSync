# ShaadiSync AWS Deployment Guide

> **Cost & Provisioning Notice:** Deploying these resources creates AWS infrastructure (DynamoDB, API Gateway HTTP API, Lambda Container Images, Step Functions, ECR, CloudWatch Logs, Amplify Gen 3 Hosting). Do not deploy without explicit AWS project authorization, and always follow the cleanup instructions below after evaluation.

---

## Live Production Deployment Summary (`ap-south-1`)

- **Public Website (Amplify Gen 3):** `https://shaadisync.amplify.app`
- **Backend API Endpoint (API Gateway HTTP API v2):** `https://twre4g4a9a.execute-api.ap-south-1.amazonaws.com/prod`
- **AWS Region (selected Region):** `ap-south-1` (Mumbai)
- **CloudFormation Stack Name:** `shaadisync-prod`
- **DynamoDB Table:** `shaadisync-prod-ShaadiSyncTable` (`PAY_PER_REQUEST`, `GSI1`, PITR enabled)
- **Step Functions State Machine:** `ShaadiSyncOptimizationStateMachine` (STANDARD)
- **Auth Mode:** Option A — FastAPI-managed HS256 JWTs (`AUTH_MODE=demo`, no Cognito)
- **Bedrock:** Disabled (`BEDROCK_ENABLED=false`)

---

## Prerequisites

1. **Active AWS Project** with CLI profile configured via browser sign-in (`aws login --profile shaadisync`) and Region `ap-south-1`.
2. **AWS CLI v2** (`2.32+`, includes `aws amplifygen3`).
3. **AWS SAM CLI** (`sam --version`).
4. **Docker Desktop** running locally (builds Linux `x86_64` Lambda container images from `backend/Dockerfile`).
5. **Node.js 22+ & npm** (for local frontend build verification).

---

## Step 1: Verify the OR-Tools Lambda Container Locally

```powershell
cd backend
docker build -t shaadisync-lambda-test .
docker run --rm --entrypoint python shaadisync-lambda-test -c `
  "from ortools.sat.python import cp_model; print('OR-Tools ready')"
```

---

## Step 2: Build and Deploy Backend with AWS SAM

```powershell
cd infrastructure

# Validate template
sam validate --template-file template.yaml --region ap-south-1 --lint

# Build Lambda container images (uses local Docker)
sam build --template-file template.yaml --region ap-south-1

# Generate a cryptographically random JWT secret (do NOT commit or print it)
$bytes = New-Object byte[] 48
[System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
$JwtSecret = [Convert]::ToBase64String($bytes).Replace('+','-').Replace('/','_').TrimEnd('=')

# Deploy backend stack (initial FrontendOrigin can be updated after Step 3)
sam deploy `
  --template-file .aws-sam\build\template.yaml `
  --stack-name shaadisync-prod `
  --region ap-south-1 `
  --profile shaadisync `
  --resolve-s3 `
  --resolve-image-repos `
  --capabilities CAPABILITY_IAM `
  --no-confirm-changeset `
  --no-fail-on-empty-changeset `
  --parameter-overrides "FrontendOrigin=http://localhost:5173 BedrockEnabled=false DemoJwtSecret=$JwtSecret"
```

Important production configuration details in `infrastructure/template.yaml`:
- `ShaadiSyncHttpApi` uses `StageName: prod`; `ShaadiSyncApiFunction` sets `API_GATEWAY_BASE_PATH: /prod` so Mangum strips the `/prod` prefix before FastAPI routing.
- `ShaadiSyncOptimizationStateMachine` includes inline CloudWatch Logs delivery IAM permissions (`logs:CreateLogDelivery`, `logs:PutResourcePolicy`, etc.) for `/aws/vendedlogs/states/${AWS::StackName}-Optimization`.
- `ShaadiSyncApiFunction` runs with `MemorySize: 2048` MB (>1 full vCPU) for responsive cold starts and 400-guest demo initialization under API Gateway HTTP API's 30-second timeout.
- `SolverFunction` runs asynchronously via Step Functions (`MemorySize: 2048` MB, `Timeout: 120` s).

Note the CloudFormation **Outputs**: `ApiEndpoint`, `DynamoDBTableName`, and `StateMachineArn`.

---

## Step 3: Deploy Frontend with AWS Amplify Gen 3

`frontend/amplify.jsonc` configures Vite build settings and SPA routing (`"spa_fallback": "/index.html"`):

```jsonc
{
  "name": "shaadisync",
  "deploy": {
    "install": "npm ci",
    "build": "npm run build",
    "output_directory": "dist"
  },
  "spa_fallback": "/index.html"
}
```

Deploy from `frontend/` (no GitHub OAuth or fork required):

```powershell
cd frontend
npm run build

# First-time app creation (creates preview & production environments)
aws amplifygen3 create --name shaadisync --profile shaadisync --region ap-south-1

# Set the deployed API Gateway endpoint (no trailing slash)
aws amplifygen3 var set VITE_API_BASE_URL "https://<api-id>.execute-api.ap-south-1.amazonaws.com/prod" `
  -e production -e preview --profile shaadisync --region ap-south-1

# Deploy to production (returns https://shaadisync.amplify.app)
aws amplifygen3 deploy -e production --profile shaadisync --region ap-south-1
```

*(If deploying from a GitHub repo you own via AWS Console, you can instead connect the repo with `aws amplifygen3 app edit --git <repo-url> --git-branch main`.)*

---

## Step 4: Update Backend CORS to the Live Amplify Domain

After obtaining the exact Amplify HTTPS domain, update `FrontendOrigin` via `sam deploy` (so SAM re-transforms API Gateway's inline OpenAPI CORS block AND updates `ShaadiSyncApiFunction`'s `CORS_ORIGINS` env var together):

```powershell
cd infrastructure
sam deploy `
  --template-file template.yaml `
  --stack-name shaadisync-prod `
  --region ap-south-1 `
  --profile shaadisync `
  --resolve-s3 `
  --resolve-image-repos `
  --capabilities CAPABILITY_IAM `
  --no-confirm-changeset `
  --no-fail-on-empty-changeset `
  --parameter-overrides "FrontendOrigin=https://shaadisync.amplify.app BedrockEnabled=false DemoJwtSecret=$JwtSecret"
```

*(If you only need to change API Gateway CORS immediately without re-running SAM, also run `aws apigatewayv2 update-api --api-id twre4g4a9a --cors-configuration "AllowOrigins=https://shaadisync.amplify.app,AllowMethods=GET,POST,PATCH,PUT,DELETE,OPTIONS,AllowHeaders=authorization,content-type" --profile shaadisync --region ap-south-1` — note that `cloudformation update-stack --use-previous-template` alone updates Lambda's `CORS_ORIGINS` env var but does NOT re-transform API Gateway's OpenAPI CORS block.)*

---

## Step 5: Verify Production Deployment

1. Health check:
   ```powershell
   Invoke-RestMethod "https://twre4g4a9a.execute-api.ap-south-1.amazonaws.com/prod/health"
   ```
   Expected: `status: healthy`, `database_backend: dynamodb`, `auth_mode: demo`, `bedrock_enabled: false`.
2. SPA deep-link check: confirm `/`, `/login`, `/planner`, and `/guest/find-seat` all return HTTP `200` (`text/html`).
3. Live app check on `https://shaadisync.amplify.app`:
   - Click **Log in as a planner** (`/login`), sign in or register, and load **Demo 400** (or create a wedding).
   - Verify seating generation and last-minute RSVP reoptimization run via Step Functions without errors.
   - Return to `/` and test guest phone login (`9800000001` in demo mode) to confirm family seating visibility.
4. CloudWatch Logs:
   - API & workflow Lambdas: `/aws/lambda/shaadisync-prod-*`
   - Step Functions: `/aws/vendedlogs/states/shaadisync-prod-Optimization`

---

## Step 6: Redeployment Instructions (Future Updates)

- **Frontend only:**
  ```powershell
  cd frontend
  npm run build
  aws amplifygen3 deploy -e production --profile shaadisync --region ap-south-1
  ```
- **Backend only:**
  ```powershell
  cd infrastructure
  sam build --template-file template.yaml --region ap-south-1
  sam deploy `
    --template-file .aws-sam\build\template.yaml `
    --stack-name shaadisync-prod `
    --region ap-south-1 `
    --profile shaadisync `
    --resolve-s3 `
    --resolve-image-repos `
    --capabilities CAPABILITY_IAM `
    --no-confirm-changeset `
    --no-fail-on-empty-changeset `
    --parameter-overrides "FrontendOrigin=https://shaadisync.amplify.app BedrockEnabled=false DemoJwtSecret=$JwtSecret"
  ```

---

## Step 7: Cleanup Instructions (Avoid Ongoing Charges)

After your hackathon evaluation, remove all provisioned AWS resources:

1. **Delete the Amplify Gen 3 app:**
   ```powershell
   aws amplifygen3 app delete --app shaadisync --profile shaadisync --region ap-south-1 --yes
   ```
2. **Delete the SAM CloudFormation stack** (removes DynamoDB, API Gateway, Lambdas, Step Functions, IAM roles, and the Step Functions log group):
   ```powershell
   sam delete --stack-name shaadisync-prod --region ap-south-1 --profile shaadisync
   ```
3. **Delete SAM-managed ECR repositories and S3 bucket** (if no longer needed):
   - Empty and delete the 4 `shaadisyncprodaea044f4/*` repositories in Amazon ECR (`ap-south-1`).
   - Empty and delete `aws-sam-cli-managed-default-samclisourcebucket-i7h15j3yhmtd` in Amazon S3.
4. **Delete retained CloudWatch Log Groups:**
   - `/aws/lambda/shaadisync-prod-*`
   - `/aws/amplifygen3/shaadisync/*`
5. **Budgets (optional):** Remove `shaadisync-warning-5usd` and `shaadisync-alert-10usd` in AWS Billing & Cost Management → Budgets.
