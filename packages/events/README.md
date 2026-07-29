# @ress/events

Cross-service event bus. In-process EventEmitter in dev; swap to Kafka /
RabbitMQ / SNS+SQS in prod without touching callers.

Same seam pattern MarketForge uses for its jobs queue (their locked
decision #14).

## The three canonical flows

1. **License → Training enrollment**
   ```js
   // In ELS after license issuance:
   await bus.publish(EVENTS.LICENSE_ISSUED, {
     clientId, product: 'ancorh', tier: 'enterprise', users: [...],
   }, { source: 'els' });

   // In RTP at boot:
   bus.subscribe(EVENTS.LICENSE_ISSUED, async (event) => {
     await enrollUsersInTracksForTier(event.payload);
   });
   ```

2. **Partner → Marketing SSO provisioning**
   `Portal.partner.added` → MarketForge Partner extension subscribes.

3. **Publication → License attribution**
   `MarketForge.publication.published` → ELS records commission attribution.

## Swap path for prod

Replace `getBus()` implementation with a driver that publishes to Kafka /
SNS and subscribes via a consumer group. The callers' code doesn't change.
Wildcard subscribe (`license.*`) is deliberately unsupported in the P0
driver — we'll add it only when the prod driver supports it natively so
dev and prod behave the same.
