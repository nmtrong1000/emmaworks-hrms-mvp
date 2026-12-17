export const environment = {
  apiUrl: 'https://api.hrms-staging.emmaworks.store',
  // Stack outputs UserPoolId and UserPoolClientId of Emmaworks-Staging.
  cognito: {
    userPoolId: 'ap-southeast-1_d1AjOcx6g',
    userPoolClientId: '5ol19rabenc8rjpnae8apgl5hq',
  },
  // Stack output WebMonitorId of Emmaworks-Staging; empty until it exists, and then no error is sent.
  rumAppMonitorId: '',
};
