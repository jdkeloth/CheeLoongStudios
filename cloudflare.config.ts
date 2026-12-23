export default {
  settings: {
    accountId: "e17e99cba981a9eca2369ae0919d5637"
  },
  worker: {
    name: "chee-loong-studios",
    compatibilityDate: "2026-12-23",
    workersDev: true,
    observability: {
      enabled: true,
      traces: {
        enabled: true
      }
    },
    assets: {
      htmlHandling: "drop-trailing-slash",
      notFoundHandling: "single-page-application"
    }
  }
};
