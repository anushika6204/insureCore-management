# Testing

## API

```bash
cd apps/api
npm install
npm test
```

Tests cover public health behavior, authentication boundaries, and malformed input.

## Analytics

```bash
cd apps/analytics
python -m venv .venv
.venv/Scripts/pip install -r requirements.txt
.venv/Scripts/python -m pytest
```

Tests cover premium calculation, coverage validation, and anomaly reporting.

## Integration and browser

Start the Docker stack and test login plus navigation through the browser. API contracts are available from `/health`, Express route implementations, and FastAPI `/docs`.
