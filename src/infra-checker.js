const { program } = require('commander');
const chalk = require('chalk');
const CLIProgress = require('cli-progress');

const Logger = {
  info: (message) => console.log(chalk.blue('ℹ'), message),
  success: (message) => console.log(chalk.green('✓'), message),
  error: (message) => console.log(chalk.red('✗'), message),
  warning: (message) => console.log(chalk.yellow('⚠'), message),
  section: (title) => console.log(chalk.bold('\n' + title + '\n' + '='.repeat(title.length)))
};

const Validators = {
  DNS: {
    name: 'DNS Resolution',
    async check(domain) {
      try {
        const start = Date.now();
        const records = execSync(`nslookup ${domain}`, { encoding: 'utf8' });
        const duration = Date.now() - start;
        
        if (records.toLowerCase().includes('name') && records.toLowerCase().includes('address')) {
          return {
            passed: true,
            duration,
            output: records
          };
        }
        return { passed: false, duration, output: records };
      } catch (error) {
        return { passed: false, duration: 0, output: error.message };
      }
    }
  },

  HTTP: {
    name: 'HTTP Endpoint',
    async check(url, options = {}) {
      const { timeout = 5000, method = 'GET' } = options;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), timeout);

      try {
        const start = Date.now();
        const response = await fetch(url, {
          method,
          signal: controller.signal,
          headers: {
            'User-Agent': 'infra-checker/1.0.0'
          }
        });
        clearTimeout(timeoutId);
        const duration = Date.now() - start;
        
        const passed = response.ok || response.status === 200;
        return {
          passed,
          status: response.status,
          duration,
          output: response.statusText
        };
      } catch (error) {
        clearTimeout(timeoutId);
        return {
          passed: false,
          duration: 0,
          output: error.message
        };
      }
    }
  },

  Port: {
    name: 'Port Availability',
    check(port) {
      const isAvailable = () => {
        try {
          const net = require('net');
          const server = net.createServer();
          server.listen(port, '127.0.0.1');
          server.once('error', () => false);
          server.once('listening', () => {
            server.close();
          });
          return true;
        } catch (error) {
          return false;
        }
      };

      const isUsed = () => {
        try {
          const net = require('net');
          const server = net.createServer();
          return new Promise((resolve) => {
            server.listen(port, '127.0.0.1');
            server.once('error', (err) => {
              if (err.code === 'EADDRINUSE') resolve(true);
              else resolve(false);
            });
            server.once('listening', () => {
              server.close(() => resolve(false));
            });
          });
        } catch (error) {
          return true;
        }
      };

      const available = isAvailable();
      return {
        passed: available,
        port,
        output: available ? 'Port is available' : 'Port is already in use'
      };
    }
  },

  SSL: {
    name: 'SSL Certificate',
    async check(hostname) {
      try {
        const start = Date.now();
        const certificate = await import('crypto').then(c => c.default ? c.default : c);
        const socket = await new Promise((resolve, reject) => {
          const tls = require('tls');
          const s = tls.connect(443, hostname, {
            rejectUnauthorized: false
          });
          s.on('secureConnect', () => resolve(s));
          s.on('error', reject);
        });

        const cert = socket.getPeerCertificate();
        const duration = Date.now() - start;
        socket.destroy();

        if (!cert) {
          return { passed: false, duration, output: 'No certificate found' };
        }

        const now = new Date();
        const expires = new Date(cert.valid_to);
        const daysUntilExpiry = Math.ceil((expires - now) / (1000 * 60 * 60 * 24));

        return {
          passed: daysUntilExpiry > 0,
          duration,
          output: `Expires in ${daysUntilExpiry} days, Issuer: ${cert.issuer.O}`
        };
      } catch (error) {
        return { passed: false, duration: 0, output: error.message };
      }
    }
  },

  Ping: {
    name: 'Network Latency',
    async check(host, count = 4) {
      const isLinux = process.platform === 'linux';
      const isDarwin = process.platform === 'darwin';

      if (!isLinux && !isDarwin) {
        return {
          passed: true,
          output: 'Ping not supported on this platform, skipping'
        };
      }

      try {
        const start = Date.now();
        const output = execSync(`ping -c ${count} ${host}`, {
          encoding: 'utf8',
          timeout: 10000
        });
        const duration = Date.now() - start;
        const lines = output.split('\n');
        const avgLine = lines.find(line => line.includes('avg'));
        
        return {
          passed: true,
          duration,
          output: avgLine ? avgLine.trim() : 'Ping completed'
        };
      } catch (error) {
        return { passed: false, duration: 0, output: error.message };
      }
    }
  },

  Environment: {
    name: 'Environment Variables',
    check(variables = {}) {
      const checks = {};
      let allPassed = true;

      for (const [name, expected] of Object.entries(variables)) {
        const actual = process.env[name];
        const passed = actual === expected;
        checks[name] = { actual, expected, passed };
        if (!passed) allPassed = false;
      }

      return {
        passed: allPassed,
        output: `Checked ${Object.keys(variables).length} variables`,
        checks
      };
    }
  }
};

async function checkDNS(domain) {
  Logger.section('DNS Resolution Check');
  const result = await Validators.DNS.check(domain);
  
  if (result.passed) {
    Logger.success(result.output);
    Logger.info(`Resolution took ${result.duration}ms`);
  } else {
    Logger.error(result.output);
  }

  return result.passed;
}

async function checkHTTP(url, options = {}) {
  Logger.section('HTTP Endpoint Check');
  const result = await Validators.HTTP.check(url, options);
  
  if (result.passed) {
    Logger.success(`Status: ${result.status} (${result.output})`);
    Logger.info(`Request took ${result.duration}ms`);
  } else {
    Logger.error(result.output);
  }

  return result.passed;
}

async function checkPort(port) {
  Logger.section('Port Availability Check');
  const result = Validators.Port.check(port);
  
  if (result.passed) {
    Logger.success(result.output);
  } else {
    Logger.error(result.output);
  }

  return result.passed;
}

async function checkSSL(hostname) {
  Logger.section('SSL Certificate Check');
  const result = await Validators.SSL.check(hostname);
  
  if (result.passed) {
    Logger.success(result.output);
    Logger.info(`Certificate check took ${result.duration}ms`);
  } else {
    Logger.error(result.output);
  }

  return result.passed;
}

async function checkPing(host, count = 4) {
  Logger.section('Network Latency Check');
  const result = await Validators.Ping.check(host, count);
  
  if (result.passed) {
    Logger.success(result.output);
    Logger.info(`Ping took ${result.duration}ms total`);
  } else {
    Logger.error(result.output);
  }

  return result.passed;
}

async function checkEnvironment(variables) {
  Logger.section('Environment Variables Check');
  const result = Validators.Environment.check(variables);
  
  if (result.passed) {
    Logger.success(result.output);
  } else {
    Logger.error(result.output);
    Object.entries(result.checks || {}).forEach(([name, check]) => {
      if (!check.passed) {
        Logger.warning(`  ${name}: expected "${check.expected}", got "${check.actual}"`);
      }
    });
  }

  return result.passed;
}

async function runChecks(checks) {
  const progressBar = new CLIProgress({
    format: '  {bar} {percentage}% | {checkName}',
    barCompleteChar: '\u2588',
    barIncompleteChar: '\u2591',
    clearOnComplete: true,
    stopOnComplete: true
  });

  const totalChecks = Object.keys(checks).length;
  const progressBars = {};
  let completed = 0;
  let totalPassed = 0;
  let totalFailed = 0;

  for (const [name, check] of Object.entries(checks)) {
    progressBars[name] = progressBar.start(1, 0, { checkName: name });
    completed++;

    try {
      const passed = await check();
      if (passed) {
        totalPassed++;
        progressBars[name].update(1, { checkName: name + ' ✓' });
      } else {
        totalFailed++;
        progressBars[name].update(1, { checkName: name + ' ✗' });
      }
      progressBars[name].stop();
    } catch (error) {
      totalFailed++;
      progressBars[name].update(1, { checkName: name + ' ✗' });
      progressBars[name].stop();
      Logger.error(`${name}: ${error.message}`);
    }
  }

  Logger.section('Summary');
  Logger.info(`Total checks: ${completed}`);
  Logger.success(`Passed: ${totalPassed}`);
  if (totalFailed > 0) {
    Logger.error(`Failed: ${totalFailed}`);
  }

  return totalFailed === 0;
}

program
  .name('infra-checker')
  .description('Infrastructure Readiness Checker CLI')
  .version('1.0.0');

program
  .command('dns <domain>')
  .description('Check DNS resolution for a domain')
  .action(async (domain) => {
    const passed = await checkDNS(domain);
    process.exit(passed ? 0 : 1);
  });

program
  .command('http <url> [options]')
  .description('Check HTTP endpoint availability')
  .option('-t, --timeout <ms>', 'Timeout in milliseconds', '5000')
  .option('-m, --method <method>', 'HTTP method', 'GET')
  .action(async (url, options) => {
    const passed = await checkHTTP(url, {
      timeout: parseInt(options.timeout),
      method: options.method
    });
    process.exit(passed ? 0 : 1);
  });

program
  .command('port <port>')
  .description('Check if a port is available')
  .action((port) => {
    const passed = checkPort(parseInt(port));
    process.exit(passed ? 0 : 1);
  });

program
  .command('ssl <hostname>')
  .description('Check SSL certificate validity')
  .action(async (hostname) => {
    const passed = await checkSSL(hostname);
    process.exit(passed ? 0 : 1);
  });

program
  .command('ping <host> [count]')
  .description('Check network latency')
  .option('-c, --count <number>', 'Number of pings', '4')
  .action(async (host, options) => {
    const passed = await checkPing(host, parseInt(options.count));
    process.exit(passed ? 0 : 1);
  });

program
  .command('env <var1>=<value1> [var2=<value2> ...]')
  .description('Check environment variables')
  .action((variablesStr) => {
    const variables = {};
    variablesStr.split(/\s+/).forEach((item) => {
      const [name, ...valueParts] = item.split('=');
      variables[name] = valueParts.join('=');
    });
    const passed = checkEnvironment(variables);
    process.exit(passed ? 0 : 1);
  });

program
  .command('check [checks...]')
  .description('Run multiple checks')
  .option('--dns <domain>', 'DNS check')
  .option('--http <url> [--method GET|POST] [--timeout 5000]', 'HTTP check')
  .option('--port <number>', 'Port availability check')
  .option('--ssl <hostname>', 'SSL certificate check')
  .option('--ping <host> [--count 4]', 'Ping check')
  .option('--env <key>=<value> [--env ...]', 'Environment variable check')
  .action(async (checks, options) => {
    const checksToRun = {};

    if (options.dns) {
      checksToRun[`DNS: ${options.dns}`] = () => checkDNS(options.dns);
    }

    if (options.http) {
      const httpChecks = [];
      if (Array.isArray(options.http)) {
        options.http.forEach(url => {
          httpChecks.push(() => checkHTTP(url));
        });
      } else {
        httpChecks.push(() => checkHTTP(options.http));
      }
      checksToRun[`HTTP: ${options.http}`] = async () => {
        const results = await Promise.all(httpChecks.map(check => check()));
        return results.every(r => r);
      };
    }

    if (options.port) {
      checksToRun[`Port: ${options.port}`] = () => checkPort(parseInt(options.port));
    }

    if (options.ssl) {
      checksToRun[`SSL: ${options.ssl}`] = () => checkSSL(options.ssl);
    }

    if (options.ping) {
      checksToRun[`Ping: ${options.ping}`] = () => checkPing(options.ping, options.count);
    }

    if (options.env) {
      if (Array.isArray(options.env)) {
        options.env.forEach(env => {
          const [name, ...valueParts] = env.split('=');
          checksToRun[`Env: ${name}`] = () => checkEnvironment({ [name]: valueParts.join('=') });
        });
      } else {
        const [name, ...valueParts] = options.env.split('=');
        checksToRun[`Env: ${name}`] = () => checkEnvironment({ [name]: valueParts.join('=') });
      }
    }

    if (Object.keys(checksToRun).length === 0) {
      Logger.warning('No checks specified. Use --help to see available options.');
      process.exit(1);
    }

    const passed = await runChecks(checksToRun);
    process.exit(passed ? 0 : 1);
  });

program.parse();
