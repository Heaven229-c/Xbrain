# app/retrievers/base_retriever.py

from abc import ABC, abstractmethod


class BaseRetriever(ABC):

    @abstractmethod
    def retrieve(self, question: str):
        pass