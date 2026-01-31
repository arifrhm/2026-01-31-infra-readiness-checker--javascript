# Infrastructure Readiness Checker

A production-ready CLI tool for checking infrastructure readiness and health.

## Features

- **DNS Resolution Check**: Verify domain name resolution
- **HTTP Endpoint Check**: Test HTTP endpoints with timeout support
- **Port Availability Check**: Check if ports are available for use
- **SSL Certificate Check**: Validate SSL certificate expiration and issuer
- **Network Latency Check**: Measure ping response time
- **Environment Variables Check**: Validate required environment variables

## Installation

```bash
npm install
```

## Usage

### Check DNS Resolution

```bash
infra-checker dns example.com
```

### Check HTTP Endpoint

```bash
infra-checker http https://example.com
```

With custom timeout and method:

```bash
infra-checker http https://api.example.com --timeout 10000 --method POST
```

### Check Port Availability

```bash
infra-checker port 8080
```

### Check SSL Certificate

```bash
infra-checker ssl example.com
```

### Check Network Latency

```bash
infra-checker ping 8.8.8.8 --count 4
```

### Check Environment Variables

```bash
infra-checker env DATABASE_URL=postgres://localhost/mydb --env API_KEY=secret123
```

### Run Multiple Checks

```bash
infra-checker check --dns example.com --http https://example.com --port 3000
```

Advanced example:

```bash
infra-checker check \
  --dns example.com \
  --http https://api.example.com \
  --ssl api.example.com \
  --port 8080 \
  --ping 8.8.8.8 \
  --env DATABASE_URL=postgres://localhost/mydb \
  --env API_KEY=secret123
```

## Command Reference

### `dns <domain>`
Check DNS resolution for a domain.

### `http <url> [options]`
Check HTTP endpoint availability.
- `--timeout <ms>`: Request timeout in milliseconds (default: 5000)
- `--method <method>`: HTTP method (default: GET)

### `port <port>`
Check if a specific port is available.

### `ssl <hostname>`
Check SSL certificate validity and expiration.

### `ping <host> [count]`
Check network latency.
- `--count`: Number of pings to perform (default: 4)

### `env <key>=<value> [more...]`
Check environment variables against expected values.

### `check [checks...]`
Run multiple checks with detailed progress tracking.

## Output Format

The tool provides colored console output:
- ✅ Green checks for passed tests
- ❌ Red checks for failed tests
- ⚠️ Yellow warnings for warnings
- ℹ️ Blue information messages

Each check includes:
- Status indication
- Execution time
- Detailed output

## Exit Codes

- `0`: All checks passed
- `1`: One or more checks failed

## Requirements

- Node.js >= 14.0.0
- npm >= 6.0.0

## Development

Run tests:

```bash
npm test
```

## License

Licensed under Apache License 2.0. See [LICENSE](LICENSE) for details.

## Contributing

Contributions are welcome. Please ensure all tests pass before submitting pull requests.

## Support

For issues and questions, please open an issue on the repository.
