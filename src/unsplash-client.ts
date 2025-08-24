import fetch from 'node-fetch';
import { UnsplashPhoto, UnsplashSearchResponse, UnsplashError, SearchOrientation, SearchColor, ContentFilter } from './types.js';

export class UnsplashClient {
  private baseUrl = 'https://api.unsplash.com';
  private accessKey: string;

  constructor(accessKey: string) {
    this.accessKey = accessKey;
  }

  private async makeRequest<T>(endpoint: string, params: Record<string, string> = {}): Promise<T> {
    const url = new URL(`${this.baseUrl}${endpoint}`);
    Object.entries(params).forEach(([key, value]) => {
      if (value) url.searchParams.append(key, value);
    });

    const response = await fetch(url.toString(), {
      headers: {
        'Authorization': `Client-ID ${this.accessKey}`,
        'Accept-Version': 'v1',
      },
    });

    if (!response.ok) {
      const errorData = await response.json() as UnsplashError;
      throw new Error(`Unsplash API error: ${errorData.errors?.join(', ') || response.statusText}`);
    }

    return response.json() as Promise<T>;
  }

  async searchPhotos(
    query: string,
    page: number = 1,
    perPage: number = 10,
    orientation?: SearchOrientation,
    color?: SearchColor,
    contentFilter: ContentFilter = 'low'
  ): Promise<UnsplashSearchResponse> {
    const params: Record<string, string> = {
      query,
      page: page.toString(),
      per_page: Math.min(perPage, 30).toString(),
      content_filter: contentFilter,
    };

    if (orientation) params.orientation = orientation;
    if (color) params.color = color;

    return this.makeRequest<UnsplashSearchResponse>('/search/photos', params);
  }

  async getRandomPhoto(
    collections?: string,
    topics?: string,
    username?: string,
    query?: string,
    orientation?: SearchOrientation,
    contentFilter: ContentFilter = 'low',
    count?: number
  ): Promise<UnsplashPhoto | UnsplashPhoto[]> {
    const params: Record<string, string> = {
      content_filter: contentFilter,
    };

    if (collections) params.collections = collections;
    if (topics) params.topics = topics;
    if (username) params.username = username;
    if (query) params.query = query;
    if (orientation) params.orientation = orientation;
    if (count && count > 1) params.count = Math.min(count, 30).toString();

    return this.makeRequest<UnsplashPhoto | UnsplashPhoto[]>('/photos/random', params);
  }

  async getPhotoDetails(photoId: string): Promise<UnsplashPhoto> {
    return this.makeRequest<UnsplashPhoto>(`/photos/${photoId}`);
  }

  async triggerDownload(downloadUrl: string): Promise<void> {
    await fetch(downloadUrl, {
      headers: {
        'Authorization': `Client-ID ${this.accessKey}`,
      },
    });
  }

  generateImageUrl(baseUrl: string, width?: number, height?: number, fit?: 'crop' | 'clip' | 'scale', quality?: number): string {
    const url = new URL(baseUrl);
    
    if (width) url.searchParams.set('w', width.toString());
    if (height) url.searchParams.set('h', height.toString());
    if (fit) url.searchParams.set('fit', fit);
    if (quality) url.searchParams.set('q', Math.min(Math.max(quality, 1), 100).toString());

    return url.toString();
  }

  generateAttribution(photo: UnsplashPhoto): string {
    return `Photo by ${photo.user.name} on Unsplash (${photo.links.html})`;
  }
}