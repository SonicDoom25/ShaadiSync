# ShaadiSync AWS Deployment Guide

> **Cost & Provisioning Notice:** Deploying these resources creates AWS infrastructure (DynamoDB, Cognito, API Gateway, Lambda Container Images, Step Functions, CloudWatch, Amplify). Do not deploy without explicit AWS account authorization, and always follow the cleanup instructions below after your hackathon demo.

---

## Prerequisites

1. **AWS CLI v2** configured (`aws configure`) with permissions for CloudFormation, ECR, Lambda, IAM, API Gateway, Step Functions, DynamoDB, Cognito, and CloudWatch.
2. **AWS SAM CLI** (`sam --version`) installed.
3. **Docker** running locally (required by `sam build` for building the Lambda container image in `backend/Dockerfile`).
4. **GitHub / Git repository** (optional, for AWS Amplify continuous deployment).

---

## Step 1: Test the OR-Tools Lambda Container Locally

Before deploying to AWS, verify the Linux x86_64 Lambda container image builds and passes the native OR-Tools import check:

```bash
cd shaadisync/backend
docker build -t shaadisync-lambda-test .
docker run --rm --entrypoint python shaadisync-lambda-test -c \
  "from app.solver import solve_seating; print('Lambda container ready')"
```

(`backend/Dockerfile` also runs a CP-SAT solve verification during `docker build`.)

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
- **Parameter `BedrockEnabled`:** `false` (or `true` if Claude model access is enabled in Bedrock).
- **Allow SAM CLI IAM role creation:** `Y`
- **Create managed ECR repositories:** `Y`

Note the CloudFormation **Outputs** printed at the end:
- `ApiEndpoint`
- `CognitoUserPoolId`
- `CognitoClientId`
- `DynamoDBTableName`
- `StateMachineArn`

---

## Step 3: Deploy Frontend on AWS Amplify

1. Open **AWS Amplify Console** → **Create new app** → Connect your Git repository (or upload build).
2. Amplify automatically detects `amplify.yml` (`appRoot: frontend`).
3. Add the following **Environment Variables** in Amplify Console:
   - `VITE_API_BASE_URL` = `<ApiEndpoint from SAM output>` (no trailing slash)
   - `VITE_AUTH_MODE` = `cognito`
   - `VITE_COGNITO_USER_POOL_ID` = `<CognitoUserPoolId>`
   - `VITE_COGNITO_CLIENT_ID` = `<CognitoClientId>`
4. Trigger a build and note the deployed Amplify domain (`https://main.<app-id>.amplifyapp.com`).
5. Update the SAM stack CORS parameter with your live Amplify origin:
   ```bash
   sam deploy --parameter-overrides FrontendOrigin=https://main.<app-id>.amplifyapp.com
   ```

---

## Step 4: Verify Production Deployment

1. Health check:
   ```bash
   curl https://<ApiEndpoint>/health
   ```
   Expected response: `{"status":"healthy","database_backend":"dynamodb","auth_mode":"cognito",...}`
2. Sign in via Cognito on the deployed Amplify URL, create a wedding or click **Load Demo Wedding**, and verify **Generate Seating** triggers the Step Functions workflow (`OptimizationJobs` transitions `pending` → `running` → `completed`).
3. Inspect CloudWatch Logs under `/aws/lambda/shaadisync-prod-*` and `/aws/vendedlogs/states/shaadisync-prod-Optimization`.

---

## Step 5: Cleanup Instructions (Avoid Ongoing Charges)

After your hackathon evaluation, remove all provisioned AWS resources:

1. **Delete the Amplify App** in the AWS Amplify Console.
2. **Delete the SAM CloudFormation stack**:
   ```bash
   sam delete --stack-name shaadisync-prod
   ```
3. **Verify ECR & S3 artifacts**: If SAM created managed ECR repositories or an S3 deployment bucket (`aws-sam-cli-managed-default-*`), empty and delete them in the AWS Console if no longer needed.
4. **Check CloudWatch Log Groups** (`/aws/lambda/shaadisync-prod-*`) and delete any retained log groups.
