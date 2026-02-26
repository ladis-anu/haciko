import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { ListingTier } from '#shared/types';

export type EventType = 'lost' | 'found';
export type AnimalType = 'dog' | 'cat' | 'bird' | 'other';
export type Gender = 'male' | 'female' | 'unknown';
export type Size = 'tiny' | 'small' | 'medium' | 'large';
export type MatchTier = 'near_exact' | 'strong' | 'possible' | 'weak';

export interface MatchContextSnapshot {
  districtId: number | null;
  eventType: EventType;
  regionId: number | null;
}

export interface BreedCandidateDetailed {
  animalType: AnimalType | null;
  breedId: number | null;
  confidence: number;
  name: string;
  source: 'fusion' | 'gemini' | 'hf';
}

export interface MatchItem {
  id: number;
  confidence: number;
  score: number;
  tier: MatchTier;
  isNearExact: boolean;
  name: string | null;
  photoUrl: string | null;
  reasonSignals: {
    sameDistrict: boolean;
    sameRegion: boolean;
    sameBreed: boolean;
    sameType: boolean;
    breedConfidenceMatch: boolean;
    visualStrong: boolean;
    photoNearDuplicate: boolean;
    recent: boolean;
  };
  summary: {
    city: string | null;
    districtId: number | null;
    eventType: EventType;
    breedId: number | null;
    regionId: number | null;
  };
}

export interface AiInferredState {
  animalType: AnimalType | null;
  breedCandidatesDetailed: BreedCandidateDetailed[];
  colorHints: string[];
  gender: Gender;
  photoFingerprint: string | null;
  queryEmbedding: number[] | null;
  size: Size | null;
  typeConfidence: number;
  breedConfidence: number;
}

export interface ReportState {
  // Form State
  eventType: EventType;
  listingTier: ListingTier;
  animalType: AnimalType;
  breedId: number | null;
  name: string;
  gender: Gender;
  color: string;
  age: string;
  size: Size;
  rewardOffered: boolean;
  rewardAmount: string;
  listingStatus: 'lost' | 'saved';
  eventDate: string;
  regionId: number | null;
  districtId: number | null;
  city: string;
  street: string;
  zip: string;
  fullName: string;
  email: string;
  phone: string;
  additionalComment: string;

  // AI State
  sessionId: string;
  aiSuggestedFields: string[];
  isAiProcessing: boolean;
  aiErrorMessage: string | null;
  aiMatches: MatchItem[];
  aiNearExact: boolean;
  aiUserContinued: boolean;
  aiLastPrefillConfidence: number | null;
  aiNoReliableMatches: boolean;
  aiAnalysisTimestamp: number | null;
  aiInferredState: AiInferredState | null;
  aiThumbnailUrl: string | null;
  aiRestoredStaleResults: boolean;
  aiAnalysisLocation: { districtId: number | null; regionId: number | null } | null;
  aiLastMatchContext: MatchContextSnapshot | null;

  // Actions
  updateForm: (
    updates: Partial<
      Omit<
        ReportState,
        | 'updateForm'
        | 'updateAiState'
        | 'applyAiPrefill'
        | 'clearAiSuggestion'
        | 'resetForm'
        | 'resetAiAssistant'
        | 'resetStore'
      >
    >,
  ) => void;
  updateAiState: (
    updates: Partial<
      Omit<
        ReportState,
        | 'updateForm'
        | 'updateAiState'
        | 'applyAiPrefill'
        | 'clearAiSuggestion'
        | 'resetForm'
        | 'resetAiAssistant'
        | 'resetStore'
      >
    >,
  ) => void;
  applyAiPrefill: (prefill: {
    animalType: AnimalType | null;
    breedId: number | null;
    color: string;
    gender: Gender;
    size: Size | null;
  }) => void;
  clearAiSuggestion: (field: string) => void;
  resetForm: (defaults?: Partial<ReportState>) => void;
  resetAiAssistant: () => void;
  resetStore: () => void;
}

function createSessionId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return '00000000-0000-4000-8000-000000000000';
}

const initialState: Omit<
  ReportState,
  | 'updateForm'
  | 'updateAiState'
  | 'applyAiPrefill'
  | 'clearAiSuggestion'
  | 'resetForm'
  | 'resetAiAssistant'
  | 'resetStore'
> = {
  eventType: 'lost',
  listingTier: 'free',
  animalType: 'dog',
  breedId: null,
  name: '',
  gender: 'unknown',
  color: '',
  age: '',
  size: 'medium',
  rewardOffered: false,
  rewardAmount: '',
  listingStatus: 'lost',
  eventDate: new Date().toISOString().split('T')[0],
  regionId: null,
  districtId: null,
  city: '',
  street: '',
  zip: '',
  fullName: '',
  email: '',
  phone: '',
  additionalComment: '',

  sessionId: createSessionId(),
  aiSuggestedFields: [],
  isAiProcessing: false,
  aiErrorMessage: null,
  aiMatches: [],
  aiNearExact: false,
  aiUserContinued: false,
  aiLastPrefillConfidence: null,
  aiNoReliableMatches: false,
  aiAnalysisTimestamp: null,
  aiInferredState: null,
  aiThumbnailUrl: null,
  aiRestoredStaleResults: false,
  aiAnalysisLocation: null,
  aiLastMatchContext: null,
};

export const useReportStore = create<ReportState>()(
  persist<ReportState>(
    (set) => ({
      ...initialState,

      updateForm: (updates) => set((state) => ({ ...state, ...updates })),

      updateAiState: (updates) => set((state) => ({ ...state, ...updates })),

      applyAiPrefill: (prefill) =>
        set((state) => {
          const nextState = { ...state };
          if (prefill.animalType) {
            nextState.animalType = prefill.animalType;
            nextState.aiSuggestedFields = [...nextState.aiSuggestedFields, 'animalType'];
          }
          if (prefill.breedId) {
            nextState.breedId = prefill.breedId;
            nextState.aiSuggestedFields = [...nextState.aiSuggestedFields, 'breedId'];
          }
          if (prefill.color.trim().length > 0) {
            nextState.color = prefill.color;
            nextState.aiSuggestedFields = [...nextState.aiSuggestedFields, 'color'];
          }
          if (prefill.gender) {
            nextState.gender = prefill.gender;
            nextState.aiSuggestedFields = [...nextState.aiSuggestedFields, 'gender'];
          }
          if (prefill.size) {
            nextState.size = prefill.size;
            nextState.aiSuggestedFields = [...nextState.aiSuggestedFields, 'size'];
          }
          nextState.aiSuggestedFields = Array.from(new Set(nextState.aiSuggestedFields));
          return nextState;
        }),

      clearAiSuggestion: (field) =>
        set((state) => ({
          ...state,
          aiSuggestedFields: state.aiSuggestedFields.filter((f) => f !== field),
        })),

      resetForm: (defaults) =>
        set((state) => ({
          ...state,
          animalType: 'dog',
          breedId: null,
          name: '',
          gender: 'unknown',
          color: '',
          age: '',
          size: 'medium',
          rewardOffered: false,
          rewardAmount: '',
          listingStatus: 'lost',
          regionId: null,
          districtId: null,
          city: '',
          street: '',
          zip: '',
          fullName: '',
          email: '',
          phone: '',
          additionalComment: '',
          ...defaults,
        })),

      resetAiAssistant: () =>
        set((state) => ({
          ...state,
          sessionId: createSessionId(),
          aiSuggestedFields: [],
          isAiProcessing: false,
          aiErrorMessage: null,
          aiMatches: [],
          aiNearExact: false,
          aiUserContinued: false,
          aiLastPrefillConfidence: null,
          aiNoReliableMatches: false,
          aiAnalysisTimestamp: null,
          aiInferredState: null,
          aiThumbnailUrl: null,
          aiRestoredStaleResults: false,
          aiAnalysisLocation: null,
          aiLastMatchContext: null,
        })),

      resetStore: () =>
        set((state) => ({
          ...initialState,
          sessionId: createSessionId(),
          isAiProcessing: false,
          aiErrorMessage: null,
          eventDate: state.eventDate, // Preserve current date default
        })),
    }),
    {
      name: 'haciko-report-storage',
      // We only store the serializable fields + session specific items.
      // isAiProcessing and aiErrorMessage should not be persisted between hard reloads.
      partialize: (state) => {
        const { isAiProcessing: _isAiProcessing, aiErrorMessage: _aiErrorMessage, ...rest } = state;
        return rest as unknown as ReportState;
      },
    },
  ),
);
