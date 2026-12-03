/** Build-time settings of staging; replaces environment.ts in the "staging" build (angular.json). */
export const environment = {
  apiUrl: 'https://api.hrms-staging.emmaworks.store',
  // Stack outputs UserPoolId and UserPoolClientId of Emmaworks-Staging (docs/DEPLOY_RUNBOOK.md).
  cognito: {
    userPoolId: 'ap-southeast-1_d1AjOcx6g',
    userPoolClientId: '5ol19rabenc8rjpnae8apgl5hq',
  },
};
