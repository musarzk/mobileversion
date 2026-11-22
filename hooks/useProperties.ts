import { useState, useEffect, useCallback, useRef } from 'react';
import axios from 'axios';
import api from '../services/api';
import { Property } from '../types';

interface UsePropertiesOptions {
    limit?: number;
    listingType?: 'sale' | 'rent' | '';
    propertyType?: string;
    minPrice?: number;
    maxPrice?: number;
    beds?: number;
    baths?: number;
    location?: string;
    category?: string;
}

interface UsePropertiesResult {
    properties: Property[];
    loading: boolean;
    error: string | null;
    hasMore: boolean;
    loadMore: () => void;
    refresh: () => void;
}

export const useProperties = (options: UsePropertiesOptions = {}): UsePropertiesResult => {
    const [properties, setProperties] = useState<Property[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [page, setPage] = useState(1);
    const [hasMore, setHasMore] = useState(true);
    
    // Use ref to keep track of the current request's abort controller
    const abortControllerRef = useRef<AbortController | null>(null);

    const fetchProperties = useCallback(async (pageNum: number, reset: boolean = false) => {
        // Cancel any existing request
        if (abortControllerRef.current) {
            abortControllerRef.current.abort();
        }

        // Create a new AbortController for this request
        const controller = new AbortController();
        abortControllerRef.current = controller;

        setLoading(true);
        setError(null);

        try {
            const params: any = {
                page: pageNum,
                limit: options.limit || 10,
            };

            if (options.listingType) params.listingType = options.listingType;
            if (options.propertyType) params.propertyType = options.propertyType;
            if (options.minPrice) params.minPrice = options.minPrice;
            if (options.maxPrice) params.maxPrice = options.maxPrice;
            if (options.beds) params.beds = options.beds;
            if (options.baths) params.baths = options.baths;
            if (options.location) params.location = options.location;
            if (options.category) params.category = options.category;

            const response = await api.get('/properties', { 
                params, 
                signal: controller.signal,
                timeout: 15000 // 15 seconds timeout
            });

            if (response.data.success) {
                const newProperties = response.data.properties || [];

                if (reset) {
                    setProperties(newProperties);
                    setPage(1);
                } else {
                    setProperties(prev => [...prev, ...newProperties]);
                }

                setHasMore(newProperties.length === (options.limit || 10));
            } else {
                setError(response.data.message || 'Failed to fetch properties');
            }
        } catch (err: any) {
            if (axios.isCancel(err) || err.name === 'CanceledError' || err.code === 'ERR_CANCELED') {
                return;
            }
            console.error('❌ Failed to fetch properties:', err.message);
            setError(err.response?.data?.message || err.message || 'Failed to fetch properties');
        } finally {
            // Only stop loading if this was the last request started
            if (abortControllerRef.current === controller) {
                setLoading(false);
            }
        }
    }, [options]);

    useEffect(() => {
        setPage(1);
        setProperties([]);
        setHasMore(true);
        fetchProperties(1, true);

        return () => {
            if (abortControllerRef.current) {
                abortControllerRef.current.abort();
            }
        };
    }, [
        options.listingType,
        options.propertyType,
        options.minPrice,
        options.maxPrice,
        options.beds,
        options.baths,
        options.location,
        options.category,
    ]);

    const loadMore = useCallback(() => {
        if (!loading && hasMore) {
            const nextPage = page + 1;
            setPage(nextPage);
            fetchProperties(nextPage, false);
        }
    }, [page, loading, hasMore, fetchProperties]);

    const refresh = useCallback(() => {
        setPage(1);
        setProperties([]);
        setHasMore(true);
        fetchProperties(1, true);
    }, [fetchProperties]);

    return {
        properties,
        loading,
        error,
        hasMore,
        loadMore,
        refresh,
    };
};
