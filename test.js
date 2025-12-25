export default async function handler(req, res) {
  // Allow CORS
  res.setHeader('Access-Control-Allow-Credentials', true);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  // Handle preflight
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  // Only allow POST requests for actual testing
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { target = 'http://104.21.47.245', requests = 100, concurrency = 10 } = req.body;
    
    // Security: Validate target is your IP
    if (!target.includes('104.21.47.245')) {
      return res.status(400).json({ error: 'Unauthorized target' });
    }

    // Rate limiting
    if (requests > 10000) {
      return res.status(400).json({ error: 'Max 10,000 requests per call' });
    }

    const results = await runLoadTest(target, requests, concurrency);
    
    res.status(200).json({
      success: true,
      target,
      totalRequests: requests,
      concurrency,
      results
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

async function runLoadTest(target, totalRequests, concurrency) {
  const batchSize = Math.min(concurrency, 50); // Max 50 concurrent
  const results = {
    successes: 0,
    failures: 0,
    responseTimes: [],
    startTime: Date.now()
  };

  for (let i = 0; i < totalRequests; i += batchSize) {
    const currentBatch = Math.min(batchSize, totalRequests - i);
    const promises = [];

    for (let j = 0; j < currentBatch; j++) {
      promises.push(makeRequest(target));
    }

    const batchResults = await Promise.allSettled(promises);
    
    batchResults.forEach(result => {
      if (result.status === 'fulfilled' && result.value.ok) {
        results.successes++;
        results.responseTimes.push(result.value.duration);
      } else {
        results.failures++;
      }
    });

    // Small delay between batches
    if (i + batchSize < totalRequests) {
      await new Promise(resolve => setTimeout(resolve, 100));
    }
  }

  results.endTime = Date.now();
  results.totalDuration = results.endTime - results.startTime;
  results.requestsPerSecond = (totalRequests / (results.totalDuration / 1000)).toFixed(2);
  
  if (results.responseTimes.length > 0) {
    results.avgResponseTime = results.responseTimes.reduce((a, b) => a + b, 0) / results.responseTimes.length;
    results.minResponseTime = Math.min(...results.responseTimes);
    results.maxResponseTime = Math.max(...results.responseTimes);
  }

  return results;
}

async function makeRequest(url) {
  const start = Date.now();
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000); // 10s timeout
    
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'LoadTestBot/1.0'
      }
    });
    
    clearTimeout(timeout);
    
    return {
      ok: response.ok,
      status: response.status,
      duration: Date.now() - start
    };
  } catch (error) {
    return {
      ok: false,
      error: error.message,
      duration: Date.now() - start
    };
  }
                         }
