import { AwsRum, JsErrorPlugin } from '@aws-rum/web-slim';

const REGION = 'ap-southeast-1';
/** Folder of the source maps in their bucket; must match SOURCE_MAPS_RELEASE_ID in infra. */
const RELEASE_ID = 'web';

export type RumClient = Pick<AwsRum, 'recordPageView' | 'recordError'>;

export function createRumClient(appMonitorId: string): RumClient {
  return new AwsRum(appMonitorId, '1.0.0', REGION, {
    endpoint: `https://dataplane.rum.${REGION}.amazonaws.com`,
    releaseId: RELEASE_ID,
    allowCookies: false,
    disableAutoPageView: true,
    suppressSessionStartEvent: true,
    sessionEventLimit: 50,
    // Angular passes the browser's errors to ErrorReporter; the plugin's own listeners would send them twice.
    eventPluginsToLoad: [new JsErrorPlugin({ ignore: () => true })],
  });
}
