import { CfnOutput, Stack, StackProps } from 'aws-cdk-lib';
import { EmailIdentity, Identity } from 'aws-cdk-lib/aws-ses';
import { Construct } from 'constructs';

export interface EmailStackProps extends StackProps {
  /** Domain every email is sent from. */
  readonly domainName: string;
}

/**
 * HLD C2 "Amazon SES": the identity of the company domain, with Easy DKIM. Its own stack, because
 * Cognito only takes an identity that is already verified: this stack is deployed first, the DKIM
 * records are added in GoDaddy, and the environment stack follows (docs/DEPLOY_RUNBOOK.md).
 */
export class EmailStack extends Stack {
  constructor(scope: Construct, id: string, props: EmailStackProps) {
    super(scope, id, props);

    const identity = new EmailIdentity(this, 'EmailIdentity', {
      identity: Identity.domain(props.domainName),
    });

    // The three CNAME records to add in GoDaddy.
    identity.dkimRecords.forEach((record, index) => {
      new CfnOutput(this, `DkimRecord${String(index + 1)}`, {
        value: `${record.name} CNAME ${record.value}`,
      });
    });
  }
}
