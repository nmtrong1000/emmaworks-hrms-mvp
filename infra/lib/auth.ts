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

/** The three roles of BRD 3. A user belongs to exactly one of these groups. */
export const ROLE_GROUPS = ['Admin', 'HR', 'Employee'] as const;

export interface AuthProps {
  readonly settings: EnvironmentSettings;
}

/** HLD C2 "Amazon Cognito": login, user accounts and role groups (ADR 0006). */
export class Auth extends Construct {
  readonly userPool: UserPool;
  readonly webClient: UserPoolClient;

  constructor(scope: Construct, id: string, props: AuthProps) {
    super(scope, id);

    this.userPool = new UserPool(this, 'UserPool', {
      // Essentials for refresh token rotation, which Lite lacks (ADR 0015).
      featurePlan: FeaturePlan.ESSENTIALS,
      // Accounts are created by Admin only (BRD 4.4).
      selfSignUpEnabled: false,
      signInAliases: { email: true },
      signInCaseSensitive: false,
      autoVerify: { email: true },
      // NFR-15.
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
      // invitations are sent by the Mail Service (ADR 0006).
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
      // A login wrong in either the email or the password gives the same answer (AC-2.01).
      preventUserExistenceErrors: true,
      // NFR-09: a role change or deactivation applies when the token is renewed.
      accessTokenValidity: Duration.hours(1),
      idTokenValidity: Duration.hours(1),
      refreshTokenValidity: Duration.days(30),
      enableTokenRevocation: true,
      // Each refresh gives a new refresh token; the old one works 10 more seconds, for a retry
      // after a lost answer (ADR 0015).
      refreshTokenRotationGracePeriod: Duration.seconds(10),
    });

    for (const role of ROLE_GROUPS) {
      this.userPool.addGroup(`${role}Group`, { groupName: role });
    }
  }
}
