# Protocol Schema v1.1

**Contract Type**: Data  
**Version**: v1.1  
**Last Updated**: 2026-02-07  
**Impacted Workspaces**: Ops Hub, V3 App, Website V3

## Schema Definition

```typescript
interface ProtocolV2 {
  id: string;
  userId: string;
  generatedAt: Timestamp;
  
  // AI-Generated Fields
  recommendedIntensity: 'low' | 'medium' | 'high';
  recommendedVolume: number; // Total reps
  reasoning: string; // AI explanation
  confidenceScore: number; // 0.0 - 1.0
  
  // Safety Bounds
  maxVolume: number;
  minRecoveryHours: number;
  
  // User Override
  userOverride: boolean;
  userFeedback?: string;
  
  // Linked Data
  healthKitSnapshot: {
    hrv: number;
    sleepHours: number;
    activityMinutes: number;
  };
}
```

## Breaking Changes from v1.0
None. This is an **additive** contract (L1).

New fields added:
- `reasoning`
- `confidenceScore`
- `healthKitSnapshot`

## Migration Path
Existing v1.0 protocols remain valid. New protocols will use v1.1 schema.

## Validation Rules
- `confidenceScore` must be >= 0.7 to auto-apply
- `maxVolume` must not exceed 200 reps
- `minRecoveryHours` must be >= 12 hours
