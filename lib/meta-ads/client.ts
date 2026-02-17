interface MetaAdsEnv {
  accessToken: string;
  adAccountId: string;
  facebookPageId: string;
  instagramActorId: string;
}

interface MetaIdResponse {
  id?: string;
  error?: {
    message?: string;
    code?: number;
  };
}

export interface MetaCreatePromotionInput {
  budgetMinor: number;
  destinationUrl: string;
  imageUrl: string | null;
  listingTitle: string;
  locationLabel: string;
  radiusKm: number;
  startAtIso: string;
  endAtIso: string;
  targetLat: number;
  targetLng: number;
}

export interface MetaCreatePromotionResult {
  adId: string;
  adSetId: string;
  campaignId: string;
  creativeId: string;
}

function getMetaAdsEnv(): MetaAdsEnv | null {
  const accessToken = process.env.META_ACCESS_TOKEN ?? '';
  const adAccountId = process.env.META_AD_ACCOUNT_ID ?? '';
  const facebookPageId = process.env.META_PAGE_ID ?? '';
  const instagramActorId = process.env.META_INSTAGRAM_ACTOR_ID ?? '';

  if (!accessToken || !adAccountId || !facebookPageId || !instagramActorId) {
    return null;
  }

  return {
    accessToken,
    adAccountId,
    facebookPageId,
    instagramActorId,
  };
}

function toMetaError(payload: MetaIdResponse): never {
  const code = payload.error?.code;
  const message = payload.error?.message ?? 'Unknown Meta Ads API error';
  throw new Error(code ? `Meta API ${code}: ${message}` : message);
}

async function postGraph(path: string, params: Record<string, string>): Promise<MetaIdResponse> {
  const env = getMetaAdsEnv();
  if (!env) {
    throw new Error('Meta Ads is not configured.');
  }

  const body = new URLSearchParams({ ...params, access_token: env.accessToken });
  const response = await fetch(`https://graph.facebook.com/v21.0/${path}`, {
    body,
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
    },
    method: 'POST',
  });

  if (!response.ok) {
    const errorBody = await response.text().catch(() => '');
    throw new Error(`Meta Ads HTTP ${response.status}: ${errorBody}`);
  }

  const json = (await response.json()) as MetaIdResponse;
  if (json.error) {
    toMetaError(json);
  }
  return json;
}

export function isMetaAdsConfigured(): boolean {
  return getMetaAdsEnv() !== null;
}

export async function createMetaPromotion(input: MetaCreatePromotionInput): Promise<MetaCreatePromotionResult> {
  const env = getMetaAdsEnv();
  if (!env) {
    throw new Error('Meta Ads is not configured.');
  }

  const campaign = await postGraph(`act_${env.adAccountId}/campaigns`, {
    buying_type: 'AUCTION',
    name: `Haciko Lost Listing ${new Date().toISOString()}`,
    objective: 'REACH',
    special_ad_categories: JSON.stringify([]),
    status: 'PAUSED',
  });

  const campaignId = campaign.id;
  if (!campaignId) {
    throw new Error('Meta campaign creation did not return id.');
  }

  const targeting = {
    geo_locations: {
      custom_locations: [
        {
          distance_unit: 'kilometer',
          latitude: input.targetLat,
          longitude: input.targetLng,
          radius: input.radiusKm,
        },
      ],
    },
    instagram_positions: ['stream', 'story', 'explore'],
    publisher_platforms: ['facebook', 'instagram'],
  };

  const adSet = await postGraph(`act_${env.adAccountId}/adsets`, {
    billing_event: 'IMPRESSIONS',
    campaign_id: campaignId,
    end_time: input.endAtIso,
    lifetime_budget: String(input.budgetMinor),
    name: `Haciko Lost Listing Ad Set ${new Date().toISOString()}`,
    optimization_goal: 'REACH',
    start_time: input.startAtIso,
    status: 'PAUSED',
    targeting: JSON.stringify(targeting),
  });

  const adSetId = adSet.id;
  if (!adSetId) {
    throw new Error('Meta ad set creation did not return id.');
  }

  const linkData: Record<string, unknown> = {
    call_to_action: {
      type: 'LEARN_MORE',
      value: {
        link: input.destinationUrl,
      },
    },
    link: input.destinationUrl,
    message: `Lost pet listing near ${input.locationLabel}`,
    name: input.listingTitle,
  };
  if (input.imageUrl) {
    linkData.image_url = input.imageUrl;
  }

  const creativePayload = {
    instagram_actor_id: env.instagramActorId,
    page_id: env.facebookPageId,
    link_data: linkData,
  };

  const creative = await postGraph(`act_${env.adAccountId}/adcreatives`, {
    name: `Haciko Lost Listing Creative ${new Date().toISOString()}`,
    object_story_spec: JSON.stringify(creativePayload),
  });

  const creativeId = creative.id;
  if (!creativeId) {
    throw new Error('Meta creative creation did not return id.');
  }

  const ad = await postGraph(`act_${env.adAccountId}/ads`, {
    adset_id: adSetId,
    creative: JSON.stringify({ creative_id: creativeId }),
    name: `Haciko Lost Listing Ad ${new Date().toISOString()}`,
    status: 'ACTIVE',
  });

  const adId = ad.id;
  if (!adId) {
    throw new Error('Meta ad creation did not return id.');
  }

  await postGraph(campaignId, { status: 'ACTIVE' });
  await postGraph(adSetId, { status: 'ACTIVE' });

  return {
    adId,
    adSetId,
    campaignId,
    creativeId,
  };
}

export async function pauseMetaPromotion(params: {
  adSetId?: string | null;
  campaignId?: string | null;
}): Promise<void> {
  if (!isMetaAdsConfigured()) {
    return;
  }

  const updates: Array<Promise<MetaIdResponse>> = [];
  if (params.adSetId) {
    updates.push(postGraph(params.adSetId, { status: 'PAUSED' }));
  }
  if (params.campaignId) {
    updates.push(postGraph(params.campaignId, { status: 'PAUSED' }));
  }
  if (updates.length) {
    await Promise.all(updates);
  }
}
