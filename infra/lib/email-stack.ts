import { CfnOutput, Stack, StackProps } from 'aws-cdk-lib';
import { EmailIdentity, Identity } from 'aws-cdk-lib/aws-ses';
import { Construct } from 'constructs';

export interface EmailStackProps extends StackProps {
  readonly domainName: string;
}

/**
 * Its own stack: Cognito only takes a verified identity, so this stack and its DKIM records come
 * before the environment stack.
 */
export class EmailStack extends Stack {
  constructor(scope: Construct, id: string, props: EmailStackProps) {
    super(scope, id, props);

    const identity = new EmailIdentity(this, 'EmailIdentity', {
      identity: Identity.domain(props.domainName),
    });

    identity.dkimRecords.forEach((record, index) => {
      new CfnOutput(this, `DkimRecord${String(index + 1)}`, {
        value: `${record.name} CNAME ${record.value}`,
      });
    });
  }
}
