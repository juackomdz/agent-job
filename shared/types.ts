export interface Offer {
  id: number;
  title: string;
  company: string;
  match: number | null;
  url: string;
  description: string;
  /** Id del CV adaptado a esta oferta, si ya se generó. */
  tailoredCvId: string | null;
}

export interface TailoredCvResult {
  id: string;
  offer: {
    id: number;
    title: string;
    company: string;
    url: string;
  };
  changes: string[];
  gaps: string[];
}

export type ProviderId = 'openai' | 'anthropic' | 'compatible';

export interface ModelOption {
  id: string;
  provider: ProviderId;
  model: string;
}

export interface ModelsResponse {
  models: ModelOption[];
  default: string | null;
}
