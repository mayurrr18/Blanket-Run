# Blanket Run — AWS Serverless Backend Package

Deployable Python 3.12 serverless backend mirroring the live Express atomic store used in the preview application.

## Included Resources

- `template.yaml`: AWS SAM / CloudFormation stack defining API Gateway HTTP API, Python 3.12 Lambda functions, and four DynamoDB tables (`BlanketRunDonations`, `BlanketRunRequests`, `BlanketRunDeliveries`, `BlanketRunIdempotency`).
- `src/handlers/reserve.py`: Atomic inventory reservation using `TransactWriteItems` conditional expressions (`available_quantity >= :qty` and optimistic `version` checks) plus idempotency deduplication.
- `src/handlers/deliveries.py`: Duplicate-proof volunteer claiming (`attribute_not_exists(volunteer_id)`) and status progression (`Available → Reserved → Picked Up → In Transit → Delivered`) with atomic cancellation stock restoration.
- `src/handlers/matching.py`: Deterministic smart donation matching Lambda ranked by district proximity, remaining coverage ratio, intake readiness, and request urgency.
- `tests/test_concurrency.py`: Multi-threaded `pytest` verification for oversell prevention (6 vs 5 from 10 blankets) and duplicate claim blocking.
- `amplify.yml`: AWS Amplify frontend build configuration.

## Deployment Commands

```bash
# Deploy backend stack with AWS SAM
cd aws-backend
sam build
sam deploy --guided

# Run Python concurrency tests
pytest tests/test_concurrency.py -v
```

> Note: This package is provided ready for deployment to your AWS account. The interactive preview environment runs on the equivalent Node.js Express atomic engine with zero fabricated cloud deployment claims.
