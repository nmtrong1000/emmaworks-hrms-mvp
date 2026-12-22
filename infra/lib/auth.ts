import { Duration, RemovalPolicy, Stack } from 'aws-cdk-lib';
import {
  AccountRecovery,
  FeaturePlan,
  UserPool,
  UserPoolClient,
  UserPoolEmail,
} from 'aws-cdk-lib/aws-cognito';
import { Construct } from 'constructs';
import { EnvironmentSettings } from './config';

export const ROLE_GROUPS = ['Admin', 'HR', 'Manager', 'Employee'] as const;

export interface AuthProps {
  readonly settings: EnvironmentSettings;
}

export class Auth extends Construct {
  readonly userPool: UserPool;
  readonly webClient: UserPoolClient;

  constructor(scope: Construct, id: string, props: AuthProps) {
    super(scope, id);

    this.userPool = new UserPool(this, 'UserPool', {
      // Essentials for refresh token rotation, which Lite lacks.
      featurePlan: FeaturePlan.ESSENTIALS,
      selfSignUpEnabled: false,
      signInAliases: { email: true },
      signInCaseSensitive: false,
      autoVerify: { email: true },
      passwordPolicy: {
        minLength: 8,
        requireUppercase: true,
        requireLowercase: true,
        requireDigits: true,
        requireSymbols: false,
        tempPasswordValidity: Duration.days(7),
      },
      accountRecovery: AccountRecovery.EMAIL_ONLY,
      // Cognito's own emails, such as the forgotten password code, go through our SES identity;
      // invitations are sent by the Mail Service.
      email: UserPoolEmail.withSES({
        fromEmail: props.settings.emailFromAddress,
        fromName: 'Emmaworks HRMS',
        sesVerifiedDomain: props.settings.emailDomain,
        sesRegion: Stack.of(this).region,
      }),
      deletionProtection: props.settings.dataRemovalPolicy === RemovalPolicy.RETAIN,
      removalPolicy: props.settings.dataRemovalPolicy,
    });

    this.webClient = this.userPool.addClient('WebClient', {
      generateSecret: false,
      authFlows: { userSrp: true },
      // A login wrong in either the email or the password gives the same answer.
      preventUserExistenceErrors: true,
      // A role change or deactivation applies when the token is renewed.
      accessTokenValidity: Duration.hours(1),
      idTokenValidity: Duration.hours(1),
      refreshTokenValidity: Duration.days(30),
      enableTokenRevocation: true,
      // Each refresh gives a new refresh token; the old one works 10 more seconds, for a retry
      // after a lost answer.
      refreshTokenRotationGracePeriod: Duration.seconds(10),
    });

    for (const role of ROLE_GROUPS) {
      this.userPool.addGroup(`${role}Group`, { groupName: role });
    }
  }
}
