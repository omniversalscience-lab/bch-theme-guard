/*!
 * BCH THEME GUARD v2.0
 * BCH(15,7,5) Error Correction Engine
 * Blogger Runtime Protection
 * License: MIT
 */

(function (global) {
  'use strict';

  const VERSION = '2.0.0';

  /* =========================================
     ENGINE 01: BCH ERROR CORRECTION
  ========================================= */

  const BCH = (() => {

    const N = 15;
    const K = 7;
    const T = 2;
    const GENERATOR = 0x1D1;

    // Generate all 128 valid codewords.
    const CODEBOOK = new Array(128);

    function encode(data) {
      if (!Number.isInteger(data) || data < 0 || data > 127) {
        throw new RangeError('BCH data must be an integer from 0 to 127.');
      }

      let work = data << 8;

      for (let bit = 14; bit >= 8; bit--) {
        if (work & (1 << bit)) {
          work ^= GENERATOR << (bit - 8);
        }
      }

      return ((data << 8) | (work & 0xFF)) >>> 0;
    }

    for (let i = 0; i < 128; i++) {
      CODEBOOK[i] = encode(i);
    }

    function popcount(value) {
      let count = 0;

      while (value) {
        value &= value - 1;
        count++;
      }

      return count;
    }

    function decode(received) {
      if (
        !Number.isInteger(received) ||
        received < 0 ||
        received >= 32768
      ) {
        throw new RangeError('Invalid BCH 15-bit codeword.');
      }

      let bestData = -1;
      let bestDistance = 16;
      let matches = 0;

      for (let i = 0; i < 128; i++) {
        const distance = popcount(received ^ CODEBOOK[i]);

        if (distance < bestDistance) {
          bestDistance = distance;
          bestData = i;
          matches = 1;
        } else if (distance === bestDistance) {
          matches++;
        }
      }

      if (bestDistance > T || matches !== 1) {
        return {
          ok: false,
          error: 'UNCORRECTABLE',
          message: 'Data is outside the guaranteed correction range.',
          distance: bestDistance
        };
      }

      return {
        ok: true,
        data: bestData,
        codeword: CODEBOOK[bestData],
        corrected: bestDistance > 0,
        errorsCorrected: bestDistance,
        distance: bestDistance
      };
    }

    function encodeBits(bits) {
      if (typeof bits !== 'string' || !/^[01]*$/.test(bits)) {
        throw new TypeError('Input must be a binary string.');
      }

      const originalLength = bits.length;

      const padded = bits +
        '0'.repeat((7 - bits.length % 7) % 7);

      const blocks = [];

      for (let i = 0; i < padded.length; i += 7) {
        const data = parseInt(padded.slice(i, i + 7), 2);

        blocks.push(
          encode(data).toString(2).padStart(15, '0')
        );
      }

      return {
        algorithm: 'BCH(15,7,5)',
        originalLength,
        blocks
      };
    }

    function decodeBits(packet) {
      if (
        !packet ||
        packet.algorithm !== 'BCH(15,7,5)' ||
        !Array.isArray(packet.blocks) ||
        !Number.isInteger(packet.originalLength) ||
        packet.originalLength < 0 ||
        packet.originalLength > packet.blocks.length * 7
      ) {
        throw new TypeError('Invalid BCH packet.');
      }

      if (packet.blocks.length !== Math.ceil(packet.originalLength / 7)) {
        throw new Error('Invalid block count.');
      }

      let output = '';
      let correctedBlocks = 0;
      let totalErrors = 0;

      for (let i = 0; i < packet.blocks.length; i++) {
        const block = packet.blocks[i];

        if (typeof block !== 'string' || !/^[01]{15}$/.test(block)) {
          throw new TypeError('Invalid block at index ' + i);
        }

        const result = decode(parseInt(block, 2));

        if (!result.ok) {
          return {
            ok: false,
            error: result.error,
            blockIndex: i
          };
        }

        if (result.corrected) {
          correctedBlocks++;
          totalErrors += result.errorsCorrected;
        }

        output += result.data.toString(2).padStart(7, '0');
      }

      return {
        ok: true,
        bits: output.slice(0, packet.originalLength),
        correctedBlocks,
        totalErrors
      };
    }

    function selfTest() {
      let tests = 0;

      for (let data = 0; data < 128; data++) {
        const original = encode(data);

        const clean = decode(original);

        if (!clean.ok || clean.data !== data) {
          return { ok: false, tests, error: 'Clean data failure' };
        }

        tests++;

        // Test every single-bit error.
        for (let i = 0; i < 15; i++) {
          const result = decode(original ^ (1 << i));

          if (!result.ok || result.data !== data) {
            return { ok: false, tests, error: 'Single-bit failure' };
          }

          tests++;
        }

        // Test every two-bit error.
        for (let i = 0; i < 15; i++) {
          for (let j = i + 1; j < 15; j++) {
            const damaged = original ^ (1 << i) ^ (1 << j);
            const result = decode(damaged);

            if (!result.ok || result.data !== data) {
              return { ok: false, tests, error: 'Double-bit failure' };
            }

            tests++;
          }
        }
      }

      return {
        ok: true,
        tests,
        message: 'All BCH correction tests passed.'
      };
    }

    return Object.freeze({
      n: N,
      k: K,
      t: T,
      encode,
      decode,
      encodeBits,
      decodeBits,
      selfTest
    });

  })();


  /* =========================================
     ENGINE 02: BLOGGER THEME MONITOR
  ========================================= */

  function createMonitor(options) {

    const config = Object.assign({
      maxLogs: 500,
      observeDOM: true,
      checkImages: true,
      checkDuplicateIDs: true,
      checkMissingAlt: true
    }, options || {});

    const logs = [];
    const listeners = new Set();

    let observer = null;
    let running = false;

    function log(type, message, severity) {

      const entry = {
        type: type,
        message: String(message || ''),
        severity: severity || 'warning',
        timestamp: new Date().toISOString()
      };

      logs.push(entry);

      if (logs.length > config.maxLogs) {
        logs.shift();
      }

      listeners.forEach(function (listener) {
        try {
          listener(entry);
        } catch (error) {
          // Listener errors must not stop monitoring.
        }
      });

      return entry;
    }

    function scan(root) {

      root = root || global.document;

      if (!root || !root.querySelectorAll) {
        return { ok: false, error: 'DOM unavailable' };
      }

      let scanned = 0;

      if (config.checkDuplicateIDs) {

        const ids = new Set();

        root.querySelectorAll('[id]').forEach(function (element) {

          scanned++;

          if (ids.has(element.id)) {
            log('duplicate-id', element.id, 'warning');
          } else {
            ids.add(element.id);
          }

        });
      }

      if (config.checkMissingAlt) {

        root.querySelectorAll('img:not([alt])').forEach(function (img) {
          log('missing-alt', img.src || 'Unknown image', 'info');
        });

      }

      if (config.checkImages) {

        root.querySelectorAll('img').forEach(function (img) {

          if (img.complete && img.naturalWidth === 0 && img.src) {
            log('broken-image', img.src, 'warning');
          }

        });

      }

      root.querySelectorAll('a[href]').forEach(function (link) {

        const href = link.getAttribute('href');

        if (href && /^\s*javascript:/i.test(href)) {
          log('unsafe-link', href, 'warning');
        }

      });

      return {
        ok: true,
        scanned,
        totalIssues: logs.length
      };
    }

    function onWindowError(event) {

      if (event.target && event.target !== global) {
        const element = event.target;

        log(
          'resource-error',
          element.src || element.href || element.tagName || 'Unknown resource',
          'error'
        );

        return;
      }

      log(
        'javascript-error',
        (event.message || 'Script error') +
          ' | ' + (event.filename || 'Unknown file') +
          ':' + (event.lineno || 0),
        'error'
      );
    }

    function onRejection(event) {

      const reason = event.reason;

      log(
        'unhandled-rejection',
        reason && (reason.message || String(reason)) || 'Unknown rejection',
        'error'
      );

    }

    function start() {

      if (running) {
        return {
          ok: true,
          message: 'Monitor already running.'
        };
      }

      running = true;

      global.addEventListener('error', onWindowError, true);
      global.addEventListener('unhandledrejection', onRejection);

      if (global.document) {

        scan(global.document);

        if (
          config.observeDOM &&
          global.MutationObserver &&
          global.document.documentElement
        ) {

          observer = new global.MutationObserver(function (records) {

            records.forEach(function (record) {

              record.addedNodes.forEach(function (node) {

                if (node.nodeType === 1) {
                  scan(node);
                }

              });

            });

          });

          observer.observe(global.document.documentElement, {
            childList: true,
            subtree: true
          });

        }

      }

      return {
        ok: true,
        message: 'Blogger Theme Monitor started.'
      };
    }

    function stop() {

      if (!running) return;

      running = false;

      global.removeEventListener('error', onWindowError, true);
      global.removeEventListener('unhandledrejection', onRejection);

      if (observer) {
        observer.disconnect();
        observer = null;
      }

      return {
        ok: true,
        message: 'Monitor stopped.'
      };
    }

    function getLogs() {
      return logs.slice();
    }

    function clearLogs() {
      logs.length = 0;
      return true;
    }

    function exportReport() {

      return JSON.stringify({
        product: 'BCH Theme Guard',
        version: VERSION,
        generatedAt: new Date().toISOString(),
        totalIssues: logs.length,
        issues: logs
      }, null, 2);

    }

    function subscribe(callback) {

      if (typeof callback !== 'function') {
        throw new TypeError('Callback must be a function.');
      }

      listeners.add(callback);

      return function unsubscribe() {
        listeners.delete(callback);
      };
    }

    return Object.freeze({
      start,
      stop,
      scan,
      getLogs,
      clearLogs,
      exportReport,
      subscribe
    });

  }


  /* =========================================
     ENGINE 03: SAFE RECOVERY UTILITIES
  ========================================= */

  function safeRecovery(callback) {

    if (typeof callback !== 'function') {
      throw new TypeError('A recovery function is required.');
    }

    try {
      const result = callback();

      return {
        ok: true,
        result
      };

    } catch (error) {

      return {
        ok: false,
        error: error.message || String(error)
      };

    }
  }


  /* =========================================
     ENGINE 04: PUBLIC API
  ========================================= */

  const API = Object.freeze({

    name: 'BCH Theme Guard',
    version: VERSION,

    BCH: BCH,

    createMonitor: createMonitor,

    safeRecovery: safeRecovery,

    start: function (options) {
      const monitor = createMonitor(options);
      monitor.start();
      return monitor;
    }

  });

  // Prevent accidental replacement.
  if (!Object.prototype.hasOwnProperty.call(global, 'BCHThemeGuard')) {
    Object.defineProperty(global, 'BCHThemeGuard', {
      value: API,
      writable: false,
      configurable: false,
      enumerable: true
    });
  }

})(window);
