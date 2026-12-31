package com.monarca.service;

import java.util.List;
import java.util.Map;

/** Delivers one notification to a batch of uni-push client ids. */
public interface PushSender {
    boolean configured();

    /** @return how many client ids the push service accepted. */
    int send(List<String> clientIds, String title, String body, Map<String, String> payload) throws Exception;
}
