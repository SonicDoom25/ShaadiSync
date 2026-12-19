# ShaadiSync AWS Deployment Guide

> **Cost & Provisioning Notice:** Deploying these resources creates AWS infrastructure (DynamoDB, API Gateway, Lambda Container Images, Step Functions, CloudWatch, Amplify). Do not deploy without explicit AWS account authorization, and always follow the cleanup instructions below after evaluation.

---

## Prerequisites

1. **Active AWS Account** (`console.aws.amazon.com`) — Note: an AWS Builder Center / Builder ID login alone cannot host resources unless linked to an AWS cloud account.
2. **AWS CLI v2** configured (`aws configure`) with permissions for CloudFormation, ECR, Lambda, IAM, API Gateway, Step Functions, DynamoDB, and CloudWatch.
3. **AWS SAM CLI** (`sam --version`) installed.
4. **Docker** running locally (required by `sam build` for building the Lambda container image in `backend/Dockerfile`).
5. **GitHub repository** (for AWS Amplify continuous deployment of `frontend/`).

---

## Step 1: Test the OR-Tools Lambda Container Locally

Before deploying to AWS, verify the Linux x86_64 Lambda container image builds and passes the native OR-Tools import check:

```bash
cd shaadisync/backend
docker build -t shaadisync-lambda-test .
docker run --rm --entrypoint python shaadisync-lambda-test -c \
  "from app.solver import solve_seating; print('Lambda container ready')"
```

---

## Step 2: Build and Deploy Backend with AWS SAM

```bash
cd shaadisync/infrastructure

# Build container images for API Lambda + Step Functions Lambdas
sam build --use-container

# Deploy interactively the first time
sam deploy --guided
```

Suggested `sam deploy --guided` answers:
- **Stack Name:** `shaadisync-prod`
- **AWS Region:** `ap-south-1` (or your preferred region)
- **Parameter `FrontendOrigin`:** Initially `http://localhost:5173`, then update to your `https://<branch>.<app-id>.amplifyapp.com` URL after Step 3.
- **Parameter `DemoJwtSecret`:** A random secret string (at least 16 characters, e.g. generated with a password generator).
- **Parameter `BedrockEnabled`:** `false` (or `true` if Claude model access is enabled in Bedrock).
- **Allow SAM CLI IAM role creation:** `Y`
- **Create managed ECR repositories:** `Y`

Note the CloudFormation **Outputs** printed at the end:
- `ApiEndpoint`
- `DynamoDBTableName`
- `StateMachineArn`

---

## Step 3: Deploy Frontend on AWS Amplify

1. Push your code to GitHub.
2. Open **AWS Amplify Console** → **Create new app** → Connect your Git repository.
3. Amplify automatically detects `amplify.yml` (`appRoot: frontend`).
4. Add the following **Environment Variable** in Amplify Console:
   - `VITE_API_BASE_URL` = `<ApiEndpoint from SAM output>` (no trailing slash)
5. Trigger a build and note the deployed Amplify domain (`https://main.<app-id>.amplifyapp.com`).
6. Update the SAM stack CORS parameter with your live Amplify origin:
   ```bash
   sam deploy --parameter-overrides FrontendOrigin=https://main.<app-id>.amplifyapp.com DemoJwtSecret=<your-secret>
   ```

---

## Step 4: Verify Production Deployment

1. Health check:
   ```bash
   curl https://<ApiEndpoint>/health
   ```
   Expected response: `{"status":"healthy","database_backend":"dynamodb","auth_mode":"demo",...}`
2. Open your Amplify URL (`/`):
   - Click **Log in as a planner** (`/login`) to register/sign in or load **Demo 400**.
   - Return to `/` and verify a guest can sign in using their **phone number** (`9800000001` in demo mode) and view their assigned table.
3. Inspect CloudWatch Logs under `/aws/lambda/shaadisync-prod-*` and `/aws/vendedlogs/states/shaadisync-prod-Optimization`.

---

## Step 5: Cleanup Instructions (Avoid Ongoing Charges)

After your evaluation, remove all provisioned AWS resources:

1. **Delete the Amplify App** in the AWS Amplify Console.
2. **Delete the SAM CloudFormation stack**:
   ```bash
   sam delete --stack-name shaadisync-prod
   ```
3. **Verify ECR & S3 artifacts**: If SAM created managed ECR repositories or an S3 deployment bucket (`aws-sam-cli-managed-default-*`), empty and delete them in the AWS Console if no longer needed.
4. **Check CloudWatch Log Groups** (`/aws/lambda/shaadisync-prod-*`) and delete any retained log groups.
