# Lambda-compatible container image bundling Python 3.12, FastAPI (Mangum), and OR-Tools CP-SAT
FROM public.ecr.aws/lambda/python:3.12

WORKDIR ${LAMBDA_TASK_ROOT}

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY app ./app

# Verify native OR-Tools shared libraries load cleanly inside the Lambda image
RUN python -c "from ortools.sat.python import cp_model; m = cp_model.CpModel(); x = m.NewBoolVar('x'); m.Add(x == 1); s = cp_model.CpSolver(); assert s.Solve(m) == cp_model.OPTIMAL"

# Default handler serves the FastAPI API via Mangum.
# Step Functions Lambdas override CMD in SAM template.yaml.
CMD ["app.main.handler"]
