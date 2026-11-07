/* App #4 GitHub Pages test transport. Original UI and 30-second refresh untouched. */
(function () {
  'use strict';
  var pendingCount = 0;
  function callAPI(method, args, success, failure) {
    var url = String(window.RONIN_APP4_API_URL || '');
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[^/]+\/exec$/.test(url)) {
      if (failure) failure(new Error('Test API URL not yet configured'));
      else console.warn('Test API URL not yet configured');
      return;
    }
    var suffix = String(Date.now()) + '_' + String(++pendingCount);
    var callback = 'ronin4cb_' + suffix;
    var script = document.createElement('script');
    var finished = false;
    var timeout;
    function complete() {
      if (finished) return false;
      finished = true;
      clearTimeout(timeout);
      try { delete window[callback]; } catch (e) { window[callback] = undefined; }
      if (script.parentNode) script.parentNode.removeChild(script);
      return true;
    }
    window[callback] = function (packet) {
      if (!complete()) return;
      if (packet && packet.ok) { if (success) success(packet.result); }
      else if (failure) failure(new Error(packet && packet.error || 'Public API error'));
    };
    script.onerror = function () {
      if (complete() && failure) failure(new Error('Unable to reach public test API'));
    };
    timeout = setTimeout(function () {
      if (complete() && failure) failure(new Error('Public test API timed out'));
    }, 45000);
    script.async = true;
    script.src = url + '?method=' + encodeURIComponent(method) +
      '&args=' + encodeURIComponent(JSON.stringify(args)) +
      '&callback=' + encodeURIComponent(callback);
    document.head.appendChild(script);
  }
  var permitted = [
    'getDashboardCriticalData', 'getDashboardSecondaryData',
    'getDashboardResultsData', 'getDashboardData',
    'getCategoryEntries', 'getOfficialCategoryResults', 'searchEntry'
  ];
  function runner() {
    var success = null, failure = null;
    var obj = {
      withSuccessHandler: function (fn) { success = fn; return obj; },
      withFailureHandler: function (fn) { failure = fn; return obj; }
    };
    permitted.forEach(function (method) {
      obj[method] = function () {
        callAPI(method, Array.prototype.slice.call(arguments), success, failure);
      };
    });
    return obj;
  }
  window.google = window.google || {};
  window.google.script = window.google.script || {};
  Object.defineProperty(window.google.script, 'run', {
    configurable: true, get: runner
  });
})();
