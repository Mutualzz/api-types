cmake_minimum_required(VERSION 3.14)
project(mutualzz-api-types VERSION 0.2.0 LANGUAGES CXX)

add_library(mutualzz-api-types INTERFACE)
add_library(mutualzz::api-types ALIAS mutualzz-api-types)
target_include_directories(mutualzz-api-types INTERFACE include)
target_compile_features(mutualzz-api-types INTERFACE cxx_std_17)
