export const environment = {
  apiUrl: 'http://localhost:3000',
  // Local development logs in to the staging user pool.
  cognito: {
    userPoolId: 'ap-southeast-1_d1AjOcx6g',
    userPoolClientId: '5ol19rabenc8rjpnae8apgl5hq',
  },
  // Errors of a developer machine are not sent.
  rumAppMonitorId: '',
};
