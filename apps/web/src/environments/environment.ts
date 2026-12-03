/** Build-time settings. This file is for local development; other environments replace it at build. */
export const environment = {
  apiUrl: 'http://localhost:3000',
  // Local development logs in to the staging user pool (phase 2 decision): the same IDs as
  // environment.staging.ts.
  cognito: {
    userPoolId: 'ap-southeast-1_d1AjOcx6g',
    userPoolClientId: '5ol19rabenc8rjpnae8apgl5hq',
  },
};
