import { Stack, StackProps } from 'aws-cdk-lib';
import {
  Certificate,
  CertificateValidation,
  ICertificate,
} from 'aws-cdk-lib/aws-certificatemanager';
import { Construct } from 'constructs';

export interface CertificateStackProps extends StackProps {
  readonly domainName: string;
}

/**
 * The web app's HTTPS certificate. CloudFront only uses certificates from us-east-1,
 * so this is the one stack outside ap-southeast-1. The DNS validation record is added by hand
 * in GoDaddy (docs/DEPLOY_RUNBOOK.md).
 */
export class CertificateStack extends Stack {
  readonly certificate: ICertificate;

  constructor(scope: Construct, id: string, props: CertificateStackProps) {
    super(scope, id, props);

    this.certificate = new Certificate(this, 'WebCertificate', {
      domainName: props.domainName,
      validation: CertificateValidation.fromDns(),
    });
  }
}
